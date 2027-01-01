(() => {
  if (window !== top || !window.ipc) return;
  const post = window.ipc.postMessage.bind(window.ipc),
    stringify = JSON.stringify;
  const send = (kind, arg = "") =>
    post(
      "__CHANNEL__" +
        "[" +
        stringify(kind) +
        "," +
        stringify(String(arg)) +
        "]",
    );
  let cfg = {
      keys: { close: "w", address: "l", new: "t", settings: "," },
      rules: { css: [] },
    },
    deny = new Set(),
    allow = new Set(),
    style,
    observer,
    pending = false;
  function matches(set, host) {
    if (!set.size) return false;
    while (host) {
      if (set.has(host)) return true;
      const i = host.indexOf(".");
      if (i < 0) break;
      host = host.slice(i + 1);
    }
    return false;
  }
  function blocked(url) {
    if (!cfg.block) return false;
    try {
      const parsed = new URL(url, document.baseURI);
      const h = parsed.hostname.replace(/\.$/, "");
      let hit = matches(deny, h);
      if (!hit && cfg.rules.paths) {
        for (let suffix = h; suffix;) {
          const prefixes = cfg.rules.paths[suffix];
          const dot = suffix.indexOf(".");
          suffix = dot < 0 ? "" : suffix.slice(dot + 1);
          if (
            Array.isArray(prefixes) &&
            prefixes.some((x) => parsed.pathname.startsWith(x))
          ) {
            hit = true;
            break;
          }
        }
      }
      if (hit && !matches(allow, h)) {
        try {
          post(
            "__CHANNEL__" +
              stringify(["hit", h, parsed.pathname.slice(0, 250)]),
          );
        } catch {}
        return true;
      }
    } catch {}
    return false;
  }
  // Windows delegates the request path to WebView2's native handler.
  const networkMode = "__NETWORK_MODE__";
  if (networkMode !== "native") {
    const fetch0 = window.fetch,
      open = XMLHttpRequest.prototype.open,
      beacon = navigator.sendBeacon?.bind(navigator);
    window.fetch = function (url, ...args) {
      if (blocked(url instanceof Request ? url.url : url))
        return Promise.reject(new TypeError("Blocked by Lantern"));
      return fetch0.call(this, url, ...args);
    };
    XMLHttpRequest.prototype.open = function (method, url, ...args) {
      if (blocked(url))
        throw new DOMException("Blocked by Lantern", "NetworkError");
      return open.call(this, method, url, ...args);
    };
    if (beacon)
      navigator.sendBeacon = (url, data) => !blocked(url) && beacon(url, data);
    for (const [cls, prop] of [
      [HTMLScriptElement, "src"],
      [HTMLImageElement, "src"],
      [HTMLIFrameElement, "src"],
      [HTMLLinkElement, "href"],
    ]) {
      const d = Object.getOwnPropertyDescriptor(cls.prototype, prop);
      if (d?.configurable && d.set)
        Object.defineProperty(cls.prototype, prop, {
          ...d,
          set(value) {
            if (!blocked(value)) d.set.call(this, value);
          },
        });
    }
  }
  // Only install YouTube-specific handling on first-party player documents.
  // Leave audio/video data, recommendations and normal playback URLs untouched.
  const youtube = /^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/i.test(
    location.hostname,
  );
  let syncVideo = () => {};
  if (youtube) {
    // Lantern's own implementation. See README for the uBO design references.
    // Only touch known player objects. No video, account or attestation edits.
    const parse = JSON.parse,
      names = [
        "playerAds",
        "adPlacements",
        "adSlots",
        "adBreakHeartbeatParams",
        "adBreakParams",
        "adBreaks",
      ];
    const marker =
      /"(?:playerAds|adPlacements|adSlots|adBreakHeartbeatParams|adBreakParams|adBreaks)"\s*:/;
    function strip(obj, known = false) {
      if (!obj || typeof obj !== "object") return;
      if (
        known ||
        obj.playabilityStatus ||
        obj.streamingData ||
        obj.videoDetails
      ) {
        for (const name of names)
          if (Object.hasOwn(obj, name)) Reflect.deleteProperty(obj, name);
      }
    }
    function clean(data, known = false) {
      if (!cfg.block || !data || typeof data !== "object") return data;
      try {
        const entry = (obj) => {
          if (!obj || typeof obj !== "object") return;
          strip(obj, known);
          strip(obj.playerResponse, true);
          strip(obj.player?.playerResponse, true);
          strip(obj.response?.playerResponse, true);
          strip(obj.playerResponse?.playerResponse, true);
          strip(obj.reelWatchEndpoint?.playerResponse, true);
          const args = obj.playerConfig?.args ?? obj.args;
          if (args && typeof args.raw_player_response === "object")
            strip(args.raw_player_response, true);
          if (
            args &&
            typeof args.player_response === "string" &&
            args.player_response.length < 8000000 &&
            marker.test(args.player_response)
          ) {
            const decoded = parse(args.player_response);
            strip(decoded, true);
            args.player_response = stringify(decoded);
          }
        };
        if (Array.isArray(data)) {
          for (let i = 0; i < Math.min(data.length, 64); i++) entry(data[i]);
        } else entry(data);
      } catch {}
      return data;
    }
    function playerUrl(s) {
      // Ignore video segments, images and unrelated APIs without URL parsing.
      if (
        typeof s === "string" &&
        !/(?:player|playlist|get_watch|watchNext|next)/.test(s)
      )
        return false;
      try {
        const u = new URL(s, location.href);
        return (
          (u.origin === location.origin ||
            u.origin === "https://www.youtube.com") &&
          /^\/(?:youtubei\/v1\/)?(?:player|playlist|get_watch|watchNext|next)\/?$/.test(
            u.pathname,
          )
        );
      } catch {
        return false;
      }
    }
    function filterText(value) {
      if (
        !cfg.block ||
        typeof value !== "string" ||
        value.length > 8000000 ||
        !marker.test(value)
      )
        return value;
      const prefix = value.startsWith(")]}'")
        ? value.slice(0, value.indexOf("\n") + 1)
        : "";
      try {
        return (
          prefix + stringify(clean(parse(value.slice(prefix.length)), true))
        );
      } catch {
        return value;
      }
    }
    const original = window.fetch;
    function wrapResponse(response) {
      if (!response?.ok || !cfg.block || !playerUrl(response.url))
        return response;
      try {
        const read = response.json,
          text = response.text,
          clone = response.clone;
        response.json = async function () {
          return clean(await read.call(this), true);
        };
        response.text = async function () {
          return filterText(await text.call(this));
        };
        response.clone = function () {
          return wrapResponse(clone.call(this));
        };
      } catch {}
      return response;
    }
    const wrapped = function (input, ...args) {
      const promise = original.call(this, input, ...args);
      return cfg.block &&
        playerUrl(typeof input === "string" ? input : input?.url || input?.href)
        ? promise.then(wrapResponse)
        : promise;
    };
    const filteredParse = function (value, ...rest) {
      const result = parse.call(this, value, ...rest);
      if (
        !cfg.block ||
        typeof value !== "string" ||
        value.length < 10 ||
        value.length > 8000000 ||
        !result ||
        typeof result !== "object" ||
        (rest.length > 0 && !marker.test(value))
      )
        return result;
      // Inspect a bounded number of known fields on the parsed object,
      // rather than scanning megabytes of JSON a second time.
      if (
        !Array.isArray(result) &&
        !result.reelWatchEndpoint &&
        !result.playerResponse &&
        !result.player &&
        !result.response &&
        !result.playerConfig &&
        !result.args &&
        !result.playabilityStatus &&
        !result.streamingData &&
        !result.videoDetails
      )
        return result;
      return clean(result);
    };
    const ajax = XMLHttpRequest.prototype;
    const xhrOpen = ajax.open;
    const hooked = new WeakSet();
    function filteredOpen(method, url, ...rest) {
      const result = xhrOpen.call(this, method, url, ...rest);
      if (!cfg.block || !playerUrl(url) || hooked.has(this)) return result;
      hooked.add(this);
      // Both XHR accessors may read the same text response.
      let last, output;
      for (const field of ["response", "responseText"]) {
        const get = Object.getOwnPropertyDescriptor(ajax, field)?.get;
        if (!get) continue;

        try {
          Object.defineProperty(this, field, {
            configurable: true,
            get() {
              const value = get.call(this);
              if (
                !cfg.block ||
                this.readyState !== 4 ||
                !playerUrl(this.responseURL)
              )
                return value;
              if (this.responseType === "json") return clean(value, true);
              if (typeof value !== "string") return value;
              if (last !== value) {
                last = value;
                output = filterText(value);
              }
              return output;
            },
          });
        } catch {}
      }
      return result;
    }
    function initial() {
      const key = "ytInitialPlayerResponse";
      try {
        const desc = Object.getOwnPropertyDescriptor(window, key);
        if (desc) {
          clean(window[key], true);
          return;
        }
        let stored;
        Object.defineProperty(window, key, {
          configurable: true,
          enumerable: true,
          get() {
            return stored;
          },
          set(value) {
            stored = clean(value, true);
          },
        });
      } catch {}
    }
    let player,
      watch,
      queued = 0;
    let clicked = new WeakSet();
    let adActive = false;
    function skip() {
      queued = 0;
      if (
        !cfg.block ||
        document.hidden ||
        !player?.isConnected ||
        !player.classList.contains("ad-showing")
      )
        return;
      const buttons = player.querySelectorAll(
        "button.ytp-skip-ad-button,button.ytp-ad-skip-button-modern,button.ytp-ad-skip-button,button.ytp-ad-skip-button-slot,.ytp-skip-ad-button__container button",
      );
      for (const button of buttons) {
        if (
          clicked.has(button) ||
          button.disabled ||
          button.getAttribute("aria-disabled") === "true" ||
          button.closest("[hidden],[aria-hidden=true]") ||
          !button.getClientRects().length ||
          getComputedStyle(button).visibility !== "visible"
        )
          continue;
        clicked.add(button);
        button.click();
        break;
      }
    }
    function schedule() {
      const active = !!player?.classList.contains("ad-showing");
      if (active !== adActive) {
        adActive = active;
        if (!active) clicked = new WeakSet();
        observePlayer();
      }
      if (!queued && !document.hidden && active)
        queued = requestAnimationFrame(skip);
    }
    function observePlayer() {
      watch?.disconnect();
      if (!player) return;
      // Outside ad breaks only the player state matters, not every video control.
      watch.observe(
        player,
        adActive
          ? {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: [
                "class",
                "hidden",
                "style",
                "disabled",
                "aria-disabled",
                "aria-hidden",
              ],
            }
          : { attributes: true, attributeFilter: ["class"] },
      );
    }
    function attach() {
      if (!cfg.block) return;
      try {
        clean(window.ytInitialPlayerResponse);
        clean(window.ytplayer?.config);
      } catch {}
      const target =
        document.getElementById("movie_player") ||
        document.querySelector(".html5-video-player");
      if (target !== player) {
        watch?.disconnect();
        player = target;
        if (!player) return;
        watch = new MutationObserver((changes) => {
          // Progress-bar and volume styles mutate at video frame rate.
          if (
            !adActive ||
            changes.some(
              (c) =>
                c.type === "childList" ||
                c.target === player ||
                c.attributeName !== "style" ||
                c.target.matches(
                  "button,.ytp-ad-skip-button-slot,.ytp-skip-ad-button__container",
                ) ||
                c.target.querySelector(
                  "button.ytp-skip-ad-button,button.ytp-ad-skip-button-modern,button.ytp-ad-skip-button",
                ),
            )
          )
            schedule();
        });
        adActive = false;
        clicked = new WeakSet();
        observePlayer();
      }
      schedule();
    }
    syncVideo = () => {
      if (cfg.block) {
        try {
          if (window.fetch === original) window.fetch = wrapped;
          if (JSON.parse === parse) JSON.parse = filteredParse;
          if (ajax.open === xhrOpen) ajax.open = filteredOpen;
          initial();
        } catch {}
        attach();
      } else {
        try {
          if (window.fetch === wrapped) window.fetch = original;
          if (JSON.parse === filteredParse) JSON.parse = parse;
          if (ajax.open === filteredOpen) ajax.open = xhrOpen;
        } catch {}
        watch?.disconnect();
        player = null;
        if (queued) cancelAnimationFrame(queued);
        queued = 0;
      }
    };
    // Synchronous snapshot, restricted to supported YouTube hosts. The IPC
    // handshake applies live settings once the document is ready.
    cfg.block = "__PLAYER_SITES__".split(",").includes(location.hostname);
    if (cfg.block) syncVideo();
    for (const event of [
      "DOMContentLoaded",
      "yt-navigate-finish",
      "yt-player-updated",
      "visibilitychange",
    ])
      document.addEventListener(event, attach);
    document.addEventListener("loadedmetadata", attach, true);
  }
  function nativeDark() {
    if (
      document.querySelector('meta[name="color-scheme"][content*="dark"]') ||
      getComputedStyle(document.documentElement).colorScheme.includes("dark")
    )
      return true;
    for (const sheet of document.styleSheets) {
      try {
        for (const r of sheet.cssRules)
          if (/prefers-color-scheme\s*:\s*dark/i.test(r.conditionText || ""))
            return true;
      } catch {}
    }
    return false;
  }
  let marked = new WeakSet(),
    wasDark = false;
  function luminance(c) {
    const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?/);
    return !m || Number(m[4]) < 0.45
      ? null
      : 0.213 * m[1] + 0.715 * m[2] + 0.072 * m[3];
  }
  function shade(el, writes) {
    if (
      !(el instanceof HTMLElement) ||
      marked.has(el) ||
      el.closest(
        "svg,video,img,canvas,iframe,picture,object,embed,style,script",
      )
    )
      return;
    const s = getComputedStyle(el),
      b = luminance(s.backgroundColor),
      t = luminance(s.color);
    const bg = b > 185 || el === document.documentElement,
      fg = t !== null && t < 130;
    if (bg || fg) writes.push([el, bg, fg]);
    marked.add(el);
  }
  // Apply local reading styles as soon as the document exists. Never wait for
  // a web font to draw article copy in Fast Text mode.
  let readingStyle;
  function earlyText() {
    if (!document.documentElement) return;
    const use = cfg.fastText && (!cfg.font || cfg.font === "Website");
    if (!use) {
      readingStyle?.remove();
      return;
    }
    readingStyle ??= document.createElement("style");
    if (!readingStyle.isConnected) {
      readingStyle.textContent =
        "article :is(p,li,blockquote), main :is(p,blockquote), [role=main] p {font-family:system-ui,-apple-system,sans-serif!important;font-kerning:normal}";
      (document.head || document.documentElement).append(readingStyle);
    }
  }
  // Constructed sheets survive replacement of the head by client-side routers.
  // Never replace site sheets. Remove only the one Lantern created.
  let cosmeticSheet, lastCSS;
  function setPageStyles(css) {
    if (
      css === lastCSS &&
      (style?.isConnected ||
        (cosmeticSheet && document.adoptedStyleSheets.includes(cosmeticSheet)))
    )
      return;
    lastCSS = css;
    try {
      if (
        "adoptedStyleSheets" in document &&
        typeof CSSStyleSheet.prototype.replaceSync === "function"
      ) {
        if (!css) {
          if (cosmeticSheet)
            document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
              (s) => s !== cosmeticSheet,
            );
          cosmeticSheet = undefined;
        } else {
          cosmeticSheet ??= new CSSStyleSheet();
          cosmeticSheet.replaceSync(css);
          if (!document.adoptedStyleSheets.includes(cosmeticSheet))
            document.adoptedStyleSheets = [
              ...document.adoptedStyleSheets,
              cosmeticSheet,
            ];
        }
        style?.remove();
        return;
      }
    } catch {}
    style?.remove();
    if (!css) return;
    style = document.createElement("style");
    style.textContent = css;
    (document.head || document.documentElement).append(style);
  }
  let pendingFrame = 0;
  function paint() {
    pending = false;
    if (!document.documentElement) return;
    earlyText();
    observer?.disconnect();
    if (pendingFrame) {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = 0;
    }
    if (wasDark)
      for (const el of document.querySelectorAll(
        "[data-lantern-bg],[data-lantern-fg]",
      )) {
        el.removeAttribute("data-lantern-fg");
        el.removeAttribute("data-lantern-bg");
      }
    marked = new WeakSet();
    let css = "";
    const text = "article p,main p,body p,body li,blockquote";
    if (cfg.minFont > 0)
      css +=
        text +
        "{font-size:max(1em," +
        Math.min(28, cfg.minFont) +
        "px)!important}";
    const font = {
      System: "system-ui",
      Monospace: "monospace",
      Georgia: "Georgia,serif",
      Verdana: "Verdana,sans-serif",
    }[cfg.font];
    if (font) css += text + "{font-family:" + font + "!important}";
    if (cfg.lineSpace && cfg.lineSpace !== "Website")
      css +=
        text +
        "{line-height:" +
        (cfg.lineSpace === "Wide" ? 2 : 1.65) +
        "!important}";
    if (cfg.underline) css += "a[href]{text-decoration:underline!important}";
    if (cfg.reducedMotion)
      css +=
        "*,*::before,*::after{transition-duration:0s!important;scroll-behavior:auto!important}";
    if (cfg.stopAnimations)
      css += "*,*::before,*::after{animation-play-state:paused!important}";

    if (cfg.block && cfg.cosmetic)
      for (const sel of cfg.rules.css) {
        try {
          if (window.CSS?.supports && !CSS.supports("selector(" + sel + ")"))
            continue;
          css += sel + "{display:none!important}\n";
        } catch {}
      }
    const dark = cfg.dark && !nativeDark();
    wasDark = !!dark;
    if (dark) {
      const bg = Math.round(72 - 0.52 * cfg.strength),
        fg = Math.round(167 + 0.85 * cfg.contrast);
      css +=
        "[data-lantern-bg]{background-color:rgb(" +
        bg +
        "," +
        bg +
        "," +
        (bg + 3) +
        ")!important;color-scheme:dark}[data-lantern-fg]{color:rgb(" +
        fg +
        "," +
        fg +
        "," +
        (fg + 2) +
        ")!important}[data-lantern-bg],[data-lantern-fg]{border-color:#48484c!important}";
      if (!cfg.media)
        css += "img,video,canvas{filter:brightness(.78)!important}";
      // Time-slice large documents and collapse overlapping mutation roots.
      // A TreeWalker avoids retaining a NodeList for every descendant.
      const roots = new Set();
      let walker,
        immediateAt = -Infinity;
      function flush() {
        pendingFrame = 0;
        const writes = [],
          until = performance.now() + 4;
        let n = 0;
        while (n < 480 && (n % 24 > 1 || performance.now() < until)) {
          if (!walker) {
            const root = roots.values().next().value;
            if (!root) break;
            roots.delete(root);
            n++;
            if (!root.isConnected || marked.has(root)) continue;
            let parent = root.parentElement;
            while (parent && !roots.has(parent)) parent = parent.parentElement;
            if (parent) continue;
            walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
          }
          shade(walker.currentNode, writes);
          n++;
          if (!walker.nextNode()) walker = null;
        }
        for (const [el, bg, fg] of writes) {
          if (bg) el.setAttribute("data-lantern-bg", "");
          if (fg) el.setAttribute("data-lantern-fg", "");
        }
        if (walker || roots.size) pendingFrame = requestAnimationFrame(flush);
      }
      roots.add(document.documentElement);
      flush();
      observer = new MutationObserver((records) => {
        for (const record of records)
          for (const el of record.addedNodes)
            if (
              el.nodeType === 1 &&
              el !== style &&
              el !== readingStyle &&
              !marked.has(el)
            )
              roots.add(el);
        // A mutation burst may produce thousands of records before the next
        // frame. Defer style reads and collapse overlapping roots once.
        if (!pendingFrame && roots.size) {
          const now = performance.now();
          if (
            roots.size < 5 &&
            now - immediateAt >= 16 &&
            [...roots].every((el) => el.childElementCount < 4)
          ) {
            immediateAt = now;
            flush();
          } else pendingFrame = requestAnimationFrame(flush);
        }
      });
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
      });
    }
    setPageStyles(css);
  }
  window.__lanternApply = (c) => {
    cfg = c;
    syncVideo();
    earlyText();
    if (networkMode !== "native") {
      deny = new Set(c.rules.deny);
      allow = new Set(c.rules.except);
    }
    if (!pending && document.readyState !== "loading") {
      pending = true;
      requestAnimationFrame(paint);
    }
  };
  addEventListener("DOMContentLoaded", () => {
    if (!pending) paint();
    send("lang", document.documentElement.lang.slice(0, 12));
  });
  addEventListener(
    "keydown",
    (e) => {
      if (!e.isTrusted || !(e.metaKey || e.ctrlKey) || e.altKey || e.repeat)
        return;
      const key = (e.shiftKey ? "Shift+" : "") + e.key.toLowerCase();
      if (
        key === "j" ||
        key === "Shift+n" ||
        Object.values(cfg.keys).includes(key) ||
        /^(Shift\+)?tab$|^[1-9]$/.test(key)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        send("key", key);
      }
    },
    true,
  );
  addEventListener(
    "contextmenu",
    (e) => {
      if (
        !e.isTrusted ||
        e.shiftKey ||
        e.target.closest?.("input,textarea,[contenteditable],img,a,video") ||
        String(getSelection())
      )
        return;
      e.preventDefault();
      send("context", e.clientX + "," + e.clientY);
    },
    true,
  );
  // Keep the original page alive when a link is opened in another tab.
  function clickedLink(e) {
    const link = e
      .composedPath()
      .find((el) => el?.matches?.("a[href],area[href]"));
    if (!link || link.hasAttribute("download")) return;
    try {
      const u = new URL(link.getAttribute("href"), link.baseURI);
      if (
        ["https:", "http:"].includes(u.protocol) &&
        !u.username &&
        !u.password &&
        u.href.length < 15000
      )
        return {
          url: u.href,
          target: link.getAttribute("target"),
          opener: link.relList?.contains("opener"),
        };
    } catch {}
  }
  function follow(e) {
    if (!e.isTrusted || e.defaultPrevented || e.altKey) return;
    const modified = e.button === 1 || e.ctrlKey || e.metaKey;
    if (e.button !== 0 && e.button !== 1) return;
    const link = clickedLink(e);
    if (
      !link ||
      (!modified && (link.opener || link.target?.toLowerCase() !== "_blank"))
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    send(
      modified ? (e.shiftKey ? "toggleLink" : "background") : "link",
      link.url,
    );
  }
  addEventListener(
    "mousedown",
    (e) => {
      if (e.button === 1 && clickedLink(e)) e.preventDefault();
    },
    true,
  );
  addEventListener("auxclick", follow, true);
  addEventListener(
    "click",
    (e) => {
      if (e.button === 0 && (e.ctrlKey || e.metaKey)) follow(e);
    },
    true,
  );
  // Let site handlers (including delegated sign-in handlers) claim the
  // click first. Send only unclaimed, ordinary blank links to the tab UI.
  addEventListener("click", (e) => {
    if (e.button === 0 && !e.ctrlKey && !e.metaKey) follow(e);
  });
  if (networkMode !== "native") {
    const changed = () => send("location");
    addEventListener("hashchange", changed);
    addEventListener("popstate", changed);
    for (const k of ["pushState", "replaceState"]) {
      const original = history[k];
      history[k] = function (...args) {
        const result = original.apply(this, args);
        changed();
        return result;
      };
    }
  }
  // Ordinary clicks stay entirely within the site. Native code enables
  // this listener only for split view or an overlapping browser card.
  function activate(e) {
    if (e.isTrusted) send("activate");
  }
  window.__lanternWatch = (enabled) => {
    if (enabled) addEventListener("pointerdown", activate, true);
    else removeEventListener("pointerdown", activate, true);
  };
  // Only booleans about activity cross the bridge. Input values never do.
  let edited = false,
    lastMedia = false;
  const players = new Set();
  function media() {
    for (const node of players)
      if (!node.isConnected || node.paused || node.ended) players.delete(node);
    const playing = players.size > 0;
    if (playing !== lastMedia) {
      lastMedia = playing;
      send("guard", playing ? "play" : "quiet");
    }
  }
  addEventListener(
    "playing",
    (e) => {
      if (e.target instanceof HTMLMediaElement) {
        players.add(e.target);
        media();
      }
    },
    true,
  );
  for (const name of ["ended", "pause", "emptied"])
    addEventListener(name, media, true);
  addEventListener(
    "input",
    (e) => {
      if (
        !edited &&
        e.isTrusted &&
        e.target?.matches?.(
          "input:not([type=button]),textarea,select,[contenteditable]",
        )
      ) {
        edited = true;
        send("guard", "edit");
      }
    },
    true,
  );
  function guard() {
    send("guard", "safe");
    if (edited) send("guard", "edit");
    if (players.size) send("guard", "play");
  }
  addEventListener("pageshow", guard);
  send("ready");
})();
