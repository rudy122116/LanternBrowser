"use strict";

const $ = (q) => document.querySelector(q),
  send = (...a) => window.ipc.postMessage(JSON.stringify(a));
const esc = (s) =>
  String(s ?? "").replace(/[<>&"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
const paths = {
  profiles:
    "M16 21v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 5a4 4 0 0 1 0 7M21 21v-2a6 6 0 0 0-3-5",
  installApp:
    "M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M16 2v11m-4-4 4 4 4-4",
  clock: "M12 2A10 10 0 1 1 11.99 2M12 6V12L16 14",
  transfers: "M12 3V15M7 10L12 15L17 10M4 15V20H20V15",
  ...toolsPaths,
  pin: "M7 3H17M9 3V10L5 14V15H19V14L15 10V3M12 15V22",
  review: "M3 5H13M3 11H10M3 17H9M13 16L16 19L22 11",

  type: "M3 19L9 4L15 19M5 14H13M17 11Q22 9 22 14V19M22 14Q16 13 16 17Q16 20 22 18",
  layout: "M3 4H21V9H3ZM3 13H10V20H3ZM14 13H21V20H14Z",
  lock: "M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17",
  split: "M3 4H21V20H3ZM12 4V20",
  swap: "M3 8H21L17 4M21 16H3L7 20",
  overview: "M8 3H21V16H18 M3 8H16V21H3Z",
  search: "M10 3A7 7 0 1 0 10 17A7 7 0 1 0 10 3M15 15L21 21",
  note: "M4 3H20V21H4ZM8 8H16M8 12H16M8 16H13",
  info: "M12 2A10 10 0 1 0 12.01 2M12 11V17M12 7V7.5",
  sidebar: "M3 5H21V19H3Z M9 5V19",
  back: "M15 4L7 12L15 20",
  forward: "M9 4L17 12L9 20",
  reload: "M19 9A8 8 0 1 0 20 14M19 3V9H13",
  shield: "M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6Z M12 3V21",
  dark: "M20 15A9 9 0 0 1 9 4A9 9 0 1 0 20 15Z",
  translate:
    "M2 5H14M8 2V5M5 8Q7 13 12 15M12 5Q11 12 3 17M12 21L17 9L22 21M14 17H20",
  bookmark: "M6 3H18V21L12 16L6 21Z",
  new: "M4 12H20M12 4V20",
  menu: "M5 12H5.6M11.7 12H12.3M18.4 12H19",
  gallery:
    "M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4V8H12V4ZM14 10V14H18V10ZM6 16V20H10V16Z",
  settings:
    "M12 3A9 9 0 1 0 12.01 3M12 8A4 4 0 1 0 12.01 8M12 1V5M12 19V23M1 12H5M19 12H23",
  close: "M6 6L18 18M6 18L18 6",
  home: "M2 11L12 3L22 11M5 9V21H19V9M10 21V14H14V21",
  keyboard: "M2 5H22V19H2ZM6 9H7M11 9H12M16 9H17M7 15H17",
  history: "M4 9A9 9 0 1 1 4 16M2 4V10H8M12 7V12L16 14",
  export: "M12 3V16M7 8L12 3L17 8M4 13V21H20V13",
};
const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
const btn = (a, t = "", i = a) =>
  '<button data-act="' +
  a +
  '" title="' +
  esc(tr(t || a)) +
  '" aria-label="' +
  esc(tr(t || a)) +
  '">' +
  icon(i) +
  "</button>";
const action = (a, t, i) =>
  '<button data-act="' +
  a +
  '">' +
  (i ? icon(i) : "") +
  esc(tr(t)) +
  "</button>";
const walls = {
  Mist: "",
  Alpine: "1470770841072-f978cf4d019e",
  Aurora: "1483347756197-71ef80e95f73",
  Arc: "1511818966892-d7d671e672a2",
  ...staticArt,
};
const photoUrl = (id, w = 2400) =>
  p?.noRemoteArt
    ? ""
    : "https://images.unsplash.com/photo-" + id + "?w=" + w + "&q=85";
const initial = [
  ["Apple", "apple.com", "#343942", "A"],
  ["Google", "google.com", "#427dea", "G"],
  ["GitHub", "github.com", "#242731", "GH"],
  ["Wikipedia", "wikipedia.org", "#606c7e", "W"],
  ["YouTube", "youtube.com", "#f73242", "▶"],
  ["Reddit", "reddit.com", "#f46529", "r"],
  ["DuckDuckGo", "duckduckgo.com", "#e15635", "D"],
  ["Rust", "rust-lang.org", "#964924", "R"],
].map(([title, h, color, letter]) => ({
  title,
  url: "https://" + h + "/",
  color,
  letter,
}));
let db,
  p,
  tabs = [],
  current,
  serial = 0,
  side = false,
  popup = "",
  category = 0,
  platform,
  toastTimer,
  statsTimer;
const field = $("#url"),
  host = (url) => (safeUrl(url) ? new URL(url).hostname : "");
const here = () => host(current.url),
  busy = () => popup || !$("#settings").hidden;
const system = matchMedia("(prefers-color-scheme: dark)");
function frameBatch(fn) {
  let pending = 0,
    latest;
  return (...args) => {
    latest = args;
    if (!pending)
      pending = requestAnimationFrame(() => {
        pending = 0;
        fn(...latest);
      });
  };
}
// Run the first edit immediately. Coalesce only subsequent edits in a burst.
function burst(fn, ms = 75) {
  let timer,
    dirty = false;
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (dirty) {
      dirty = false;
      fn();
    }
  }
  const invoke = () => {
    if (!timer) fn();
    else dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
  };
  invoke.flush = flush;
  return invoke;
}
function notice(s) {
  clearTimeout(toastTimer);
  $("#toast").hidden = false;
  $("#toast").textContent = tr(s);
  toastTimer = setTimeout(() => ($("#toast").hidden = true), 3600);
}
function today() {
  if (db.date !== day()) {
    db.today = 0;
    db.date = day();
  }
  return db.today;
}
let persistedHistory;
function save() {
  if (!p.remember || !p.recentSearches) db.searches = [];
  if (privateMode || siteApp) {
    clearTimeout(noteTimer);
    clearTimeout(statsTimer);
    noteTimer = statsTimer = undefined;
    send("configure", p);
    return;
  }
  if (db.date === day()) recordDay();
  if (!p.shieldDetails) for (const t of tabs) delete t.hits;
  clearTimeout(noteTimer);
  clearTimeout(statsTimer);
  noteTimer = statsTimer = undefined;
  db.selected = Math.max(0, tabs.indexOf(current));
  db.pinCount = p.restore ? pinnedCount() : 0;
  db.session = p.restore ? tabs.map((t) => t.url) : [];
  const { image, ...state } = db;
  // Visits already reach the Rust writer as individual records. Omit the
  // unchanged array, while retaining explicit resets, deletions and imports.
  if (profileSent && persistedHistory === db.history) delete state.history;
  send("save", state);
  persistedHistory = db.history;
  profileSent = true;
}
// Background, glass, highlight and mode. No remote assets required.
const palettes = {
  Safari: ["#272a2e", "#34383e", "#9ccbff", true],
  Midnight: ["#0e1222", "#1d233a", "#9caeff", true],
  Cobalt: ["#101c34", "#1a3254", "#7ccaff", true],
  Orchid: ["#241327", "#3b2344", "#f1a4f6", true],
  Rosewood: ["#26171e", "#422630", "#ffb3b9", true],
  Moss: ["#171e16", "#293527", "#badd89", true],
  Copper: ["#211814", "#3b2a22", "#ffaf77", true],
  Storm: ["#17202a", "#283743", "#b5d8eb", true],
  Plum: ["#211929", "#382943", "#deb2eb", true],
  Petrol: ["#0d2021", "#1c383b", "#76d9cb", true],
  Ink: ["#070809", "#151619", "#f7f8fa", true],
  Graphite: ["#17191c", "#282b30", "#f5ba71", true],
  Sand: ["#f1e7d5", "#fff7ea", "#8b5014", false],
  Porcelain: ["#e8edf2", "#f9fcff", "#325b89", false],
  Mint: ["#e0f2ed", "#f3fffb", "#006450", false],
  Peach: ["#f9e8dc", "#fff7f2", "#993c1e", false],
  Periwinkle: ["#e6e8fc", "#f7f7ff", "#493d9a", false],
  Parchment: ["#f1ebd9", "#fffbed", "#70591c", false],

  Dark: ["#111317", "#202329", "#f5b959", true],
  Obsidian: ["#020204", "#101114", "#c2c7d4", true],
  Fjord: ["#101b2c", "#1b3047", "#82d5fb", true],
  Spruce: ["#0f1f1b", "#1c342d", "#8fdfb9", true],
  Amethyst: ["#1d172b", "#352950", "#c8afff", true],
  Espresso: ["#211915", "#392c25", "#f6c48a", true],
  Ember: ["#211417", "#3c2529", "#ff9481", true],
  Lagoon: ["#0b1c25", "#153944", "#5ee5e2", true],
  Carbon: ["#13171a", "#252b30", "#d1ec7b", true],
  Light: ["#eef0f2", "#f9fafb", "#2163b9", false],
  Linen: ["#f4ecde", "#fffaf2", "#914e18", false],
  Blossom: ["#f9e8ed", "#fff8fa", "#a2325a", false],
  Glacier: ["#e4effc", "#f6fbff", "#1e5ab4", false],
  Sage: ["#e7efe5", "#f7fcf6", "#266449", false],
  Iris: ["#eee8fa", "#fbf9ff", "#6a41ad", false],
};
const themeNames = ["System", ...Object.keys(palettes)];
function effectiveTheme(hour = new Date().getHours()) {
  const { dayHour: d, nightHour: n } = p;
  const day = d < n ? hour >= d && hour < n : hour >= d || hour < n;
  const name = p.schedule ? (day ? p.dayTheme : p.nightTheme) : p.theme;
  return name === "System" ? (system.matches ? "Dark" : "Light") : name;
}
function applyPalette(root) {
  const name = effectiveTheme(),
    [base, sheet, accent, dark] = palettes[name];
  root.dataset.activeTheme = name;
  root.classList.toggle("dark", dark);
  root.classList.toggle("tinted", !["Light", "Dark"].includes(name));
  root.style.setProperty("--base", base);
  root.style.setProperty(
    "--sheet",
    sheet
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
      .join(","),
  );
  if (p.themeAccent && root.classList.contains("tinted"))
    root.style.setProperty("--accent", accent);
}
function paletteGrid() {
  return (
    '<div class="swatches">' +
    Object.entries(palettes)
      .map(
        ([name, [base, sheet, accent]]) =>
          '<button data-palette="' +
          name +
          '" aria-pressed="' +
          (effectiveTheme() === name) +
          '"><i style="--base:' +
          base +
          ";--panel:" +
          sheet +
          ";--spot:" +
          accent +
          '"></i>' +
          name +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
let pair = null;
function splitBar() {
  const bar = $("#splitBar");
  bar.hidden = !pair;
  if (!pair) {
    if (bar.firstChild) bar.replaceChildren();
    return;
  }
  const pane = (t) =>
    '<button class="clip" data-tab="' +
    t.id +
    '" aria-pressed="' +
    (current === t) +
    '">' +
    esc(host(t.url)) +
    "</button>";
  const key = [
    current.id,
    pair[0].id,
    pair[0].url,
    pair[1].id,
    pair[1].url,
  ].join(" ");
  if (bar.firstChild && bar.viewKey === key) return;
  bar.viewKey = key;
  bar.innerHTML =
    pane(pair[0]) +
    btn("swap", "Swap sides", "swap") +
    pane(pair[1]) +
    btn("unsplit", "Exit split view", "close");
}
function splitWith(t) {
  if (!t?.url || !current.url || t === current || !tabs.includes(t))
    return dismiss();
  pair = [current, t];
  wake(t);
  dismiss();
}
function panel(name, html) {
  popup = name;
  const box = $("#pop");
  $("#settings").hidden = true;
  box.hidden = $("#backdrop").hidden = false;
  box.className = "quick";
  box.style.top = "12vh";
  box.style.left = "max(12px, calc(50% - 265px))";
  box.innerHTML = html;
  box.scrollTop = 0;
  layout();
}
function sets() {
  const count = tabs.filter((t) => t.url).length;
  panel(
    "sets",
    '<div class="setHead"><h2>Tab sets</h2>' +
      btn("dismiss", "Close", "close") +
      '</div><p>Save open addresses on this device. Reopening a set keeps your current tabs.</p><form id="setForm"><input required maxlength="48" aria-label="Set name" placeholder="Name this set"><button ' +
      (count ? "" : "disabled") +
      ">Save " +
      count +
      ' tabs</button></form><div id="savedSets"></div>',
  );
  const list = $("#savedSets");
  db.collections.forEach((group, i) => {
    const row = document.createElement("div");
    row.className = "setHead";
    row.innerHTML =
      '<button class="clip">' +
      esc(group.name) +
      " · " +
      group.urls.length +
      "</button><button>Delete</button>";
    row.firstChild.onclick = () => restoreSet(group);
    row.lastChild.onclick = () => {
      if (row.lastChild.textContent === "Delete") {
        row.lastChild.textContent = "Confirm deletion";
        return;
      }
      db.collections.splice(i, 1);
      save();
      sets();
    };
    list.append(row);
  });
  $("#setForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("#setForm input").value.trim();
    const urls = tabs.map((t) => t.url).filter(safeUrl);
    if (!urls.length || !name) return;
    db.collections.unshift({ name, urls });
    save();
    sets();
  };
  $("#setForm input").focus();
}
function restoreSet(group) {
  const urls = group.urls.filter(safeUrl);
  if (!urls.length) return;
  const items = urls.map((url) => makeTab(url, true));
  tabs.push(...items);
  selectTab(items[0]);
}
function commands(split = false) {
  const options = [];
  const item = (text, kind, run) => options.push({ text, kind, run });
  if (split) {
    for (const t of tabs)
      if (t !== current && t.url)
        item(t.title || t.url, host(t.url), () => splitWith(t));
  } else {
    for (const [name, label] of Object.entries(layouts))
      item(name + " · " + label, "Home layout", () => {
        setDesign(name);
        if (current.url) selectTab(add());
        else start();
      });
    db.setups.forEach((value, i) =>
      item(value.name, "Home setup", () => useSetup(i)),
    );
    item("Toggle Liquid Glass", "Display", () => act("glassToggle"));
    item("New incognito window", "Private browsing", () =>
      act("privateWindow"),
    );
    item("Safari theme and start page", "Themes", () => act("safariTheme"));
    item("Downloads", "Action", () => act("transfers"));
    item("Widget studio", "Home", () => settings(18));
    item("Filter checker", "Privacy", () => settings(19));
    item("New tab", "Action", () => act("new"));
    item(current.pinned ? "Unpin tab" : "Pin tab", "Action", () =>
      pinTab(current),
    );
    item(
      vertical() ? "Horizontal tabs" : "Vertical tabs",
      "Layout",
      toggleLayout,
    );
    item("Review duplicates and unload tabs", "Action", cleanup);
    item("Saved tab sets", "Library", sets);
    item(tr("Themes"), "Settings", () => settings(13));
    if (current.url)
      item(pair ? "Exit split view" : "Split view", "Action", () =>
        act(pair ? "unsplit" : "split"),
      );
    if (current.url) item("Save for later", "Action", () => act("readLater"));
    if (recentlyClosed.length)
      item("Reopen closed tab", "Action", () => act("reopen"));
    item("Bookmarks and history", "Sidebar", () => act("sidebar"));
    for (const t of tabs)
      item((t.title || "") + " " + (t.url || tr("Start Page")), "Tab", () =>
        selectTab(t),
      );
    for (const set of db.collections)
      item(set.name, "Set", () => restoreSet(set));
    categories.forEach(([name], i) => {
      if (i !== 13) item(tr(name), "Settings", () => settings(i));
    });
    for (const b of [...db.bookmarks, ...db.reading])
      item((b.title || "") + " " + b.url, "Saved", () => go(b.url, true));
    for (const name of Object.keys(palettes))
      item(name, "Theme", () => {
        p.theme = name;
        p.schedule = false;
        theme();
        save();
        draw();
      });
  }
  panel(
    "commands",
    '<input autocomplete="off" id="cmdQuery" aria-label="Find command" placeholder="' +
      (split
        ? "Choose a second website"
        : "Search tabs, commands, themes and saved pages") +
      '"><div id="cmdList"></div>',
  );
  const input = $("#cmdQuery"),
    list = $("#cmdList");
  let index, results;
  function paint() {
    list.innerHTML =
      results
        .map(
          ({ text, kind }, i) =>
            '<button aria-pressed="' +
            (i === index) +
            '"><span class="clip">' +
            esc(text) +
            "</span><small>" +
            esc(kind) +
            "</small></button>",
        )
        .join("") ||
      "<p>" +
        (split && !options.length
          ? "Open a second website first."
          : "No matches") +
        "</p>";
    Array.from(list.children).forEach((el, i) => (el.onclick = () => run(i)));
    list.children[index]?.scrollIntoView({ block: "nearest" });
  }
  function run(i) {
    const choice = results[i];
    if (choice) {
      dismiss();
      choice.run();
    }
  }
  input.oninput = () => {
    const parts = input.value.trim().toLowerCase().split(/\s+/);
    results = options
      .filter((o) =>
        parts.every((word) =>
          (o.text + " " + o.kind).toLowerCase().includes(word),
        ),
      )
      .slice(0, 100);
    index = 0;
    paint();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) return run(index);
    if (!results.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    index =
      (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
      results.length;
    paint();
  };
  input.oninput();
  input.focus();
}

// Four stable groups keep the address field centered and native captions clear.
// Keep references to the live buttons so status, labels and badges travel too.
const toolbar = (() => {
  const base =
    "sidebar back forward start shield translate dark reload bookmark transfers overview new menu".split(
      " ",
    );
  const bar = $("#bar"),
    strip = $("#arrangeBar");
  let buttons = new Map(),
    order = base.slice(),
    editing = false,
    selected,
    drag,
    suppress = false,
    cancelTimer;
  const items = () => order.map((k) => buttons.get(k));
  function decode(text) {
    if (typeof text !== "string" || text.length > 220) return base.slice();
    const ids = text.split(" ");
    return ids.length === base.length && base.every((k) => ids.includes(k))
      ? ids
      : base.slice();
  }
  function bind() {
    const nodes = bar.querySelectorAll(
      "#left>button,#right>button,#tools>button,#leading>button",
    );
    buttons = new Map([...nodes].map((b) => [b.dataset.act, b]));
    for (const node of buttons.values()) {
      node.dataset.tool = node.dataset.act;
      node.draggable = false;
    }
    apply(true);
  }
  function apply(force = false) {
    const next = decode(p.toolbarOrder);
    if (!force && order.join(" ") === next.join(" ")) return;
    order = next;
    const nodes = items();
    $("#left").replaceChildren(...nodes.slice(0, 4));
    $("#leading").replaceChildren(nodes[4]);
    $("#tools").replaceChildren(...nodes.slice(5, 8));
    $("#right").replaceChildren(...nodes.slice(8));
    bar.classList.toggle("personal", order.join(" ") !== base.join(" "));
  }
  function choose(node) {
    selected?.classList.remove("picked");
    selected = node;
    selected?.classList.add("picked");
  }
  function commit(next, focus) {
    p.toolbarOrder = next.join(" ") === base.join(" ") ? "" : next.join(" ");
    choose(null);
    apply();
    save();
    layout();
    if (focus) {
      focus.focus({ preventScroll: true });
      glassMotion.spring(focus);
    }
  }
  function move(from, to) {
    if (!from || !to || from === to) return;
    const next = order.slice(),
      i = next.indexOf(from.dataset.tool),
      j = next.indexOf(to.dataset.tool);
    if (i < 0 || j < 0) return;
    if (from.parentNode === to.parentNode)
      next.splice(j, 0, ...next.splice(i, 1));
    else [next[i], next[j]] = [next[j], next[i]];
    commit(next, from);
  }
  function mode(on) {
    cancel();
    choose(null);
    if (on && busy()) dismiss();
    editing = on;
    strip.hidden = !on;
    bar.classList.toggle("arranging", on);
    buttons
      .get("translate")
      .setAttribute("aria-disabled", String(!on && !current.url));
    if (on) buttons.get(order[0]).focus({ preventScroll: true });
    layout();
  }
  function cancel() {
    if (!drag) return;
    if (drag.ghost) {
      suppress = true;
      clearTimeout(cancelTimer);
      cancelTimer = setTimeout(() => (suppress = false), 250);
    }
    const d = drag;
    drag = null;
    d.over?.classList.remove("dropHere");
    d.node.classList.remove("inTransit");
    d.ghost?.remove();
    bar.classList.remove("dragTools");
    if (d.node.hasPointerCapture(d.id)) d.node.releasePointerCapture(d.id);
  }
  function target(event) {
    const node = event.target.closest("[data-tool]");
    return node && bar.contains(node) ? node : null;
  }
  bar.addEventListener("contextmenu", (e) => {
    if (e.target.closest("#caption,#lights,#compact,input")) return;
    e.preventDefault();
    mode(!editing);
  });
  bar.addEventListener("pointerdown", (e) => {
    const node = target(e);
    if (!node || e.button !== 0 || e.isPrimary === false || busy()) return;
    cancel();
    suppress = false;
    drag = { node, id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag;
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        if (!d.node.isConnected) return cancel();
        d.node.setPointerCapture(d.id);
        bar.classList.add("dragTools");
        d.boxes = items()
          .map((node) => ({ node, box: node.getBoundingClientRect() }))
          .filter((t) => t.box.width);
        const ghost = document.createElement("div");
        ghost.className = "toolGhost";
        ghost.ariaHidden = "true";
        ghost.innerHTML = d.node.innerHTML;
        document.body.append(ghost);
        d.ghost = ghost;
        d.node.classList.add("inTransit");
      }
      d.ghost.style.transform =
        "translate3d(" + (e.clientX - 19) + "px," + (e.clientY - 19) + "px,0)";
      const hit = d.boxes.find(
        ({ box: b }) =>
          e.clientX >= b.left - 2 &&
          e.clientX <= b.right + 2 &&
          e.clientY >= b.top - 8 &&
          e.clientY <= b.bottom + 8,
      )?.node;
      if (hit !== d.over) {
        d.over?.classList.remove("dropHere");
        d.over = hit;
        if (hit !== d.node) hit?.classList.add("dropHere");
      }
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { node, ghost, over } = drag;
      cancel();
      if (ghost) {
        if (over) move(node, over);
      }
    },
    true,
  );
  document.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", cancel);
  window.addEventListener("resize", cancel);
  document.addEventListener(
    "click",
    (e) => {
      const node = target(e);
      if (suppress && bar.contains(e.target)) {
        suppress = false;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!editing) return;
      if (!node && !strip.contains(e.target)) {
        mode(false);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (node) {
        if (selected && selected !== node) move(selected, node);
        else choose(selected ? null : node);
      } else if (e.target.closest("#resetTools")) commit(base);
      else if (e.target.closest("#doneTools")) mode(false);
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && (editing || drag)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (drag?.ghost) cancel();
        else mode(false);
        return;
      }
      const node = target(e);
      if (
        !node ||
        !(editing || e.altKey) ||
        !["ArrowLeft", "ArrowRight"].includes(e.key)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const shown = items().filter((b) => b.getClientRects().length);
      move(node, shown[shown.indexOf(node) + (e.key === "ArrowLeft" ? -1 : 1)]);
    },
    true,
  );
  return { bind, apply, decode, mode, reset: () => commit(base) };
})();

function theme() {
  toolbar.apply();
  const root = document.documentElement;
  root.style.setProperty("--blur", p.blur + "px");
  root.style.setProperty("--opacity", p.opacity / 100);
  root.dataset.shape = p.iconShape;
  root.dataset.density = p.density;
  root.dataset.toolbar = p.toolbarStyle;
  root.dataset.closes = p.tabClose;
  root.style.setProperty("--tabWidth", p.tabWidth + "px");
  root.style.setProperty(
    "--accent",
    {
      Honey: "#e4b578",
      Blue: "#78b7ff",
      Mint: "#75d3ae",
      Lilac: "#c8a9ff",
      Rose: "#fe979f",
    }[p.accent],
  );
  applyPalette(root);
  const styles = {
    "--uiSize": p.uiSize + "px",
    "--tabSize": p.tabSize + "px",
    "--heading": p.titleWeight,
    "--tracking": p.letterSpace / 100 + "em",
    "--round": p.radius + "px",
    "--width": p.homeWidth + "px",
    "--gap": p.topGap + "vh",
    "--columns": p.columns,
    "--cardGap": p.cardGap + "px",
    "--noteLines": p.noteLines,
    "--ease":
      (p.motionSpeed === "Relaxed" ? "220ms" : "135ms") +
      " cubic-bezier(.2,.7,.25,1)",
  };
  for (const [k, v] of Object.entries(styles)) root.style.setProperty(k, v);
  for (const k of ["uiFont", "cardMode", "skyStyle", "searchShape"])
    root.dataset[k] = p[k];
  for (const k of ["highContrast", "solid", "maskNote"])
    root.classList.toggle(k, p[k]);
  if (p.customAccent) root.style.setProperty("--accent", p.accentHex);
  for (const [selector, key] of [
    ["#bar [data-act=start]", "showHome"],
    ["#bar [data-act=dark]", "showMoon"],
    ["#bar [data-act=translate]", "showTranslator"],
    ["#bar [data-act=bookmark]", "showBookmarks"],
    ["#shield", "showShield"],
  ])
    $(selector).hidden = !p[key];
  root.classList.toggle("noLabels", !p.showLabels);
  root.classList.toggle("still", !p.animations || p.motionSpeed === "Instant");
  if (!p.animations || p.motionSpeed === "Instant") paneMotion?.cancel();
  root.style.setProperty("--tileSize", p.tileSize + "px");
  root.style.setProperty("--dim", p.dim / 100);
  displayState();
  paintWall();
}
system.onchange = theme;
let toolbarHeight = 0,
  pendingScroll = 0;
// A normal tab switch leaves the toolbar geometry unchanged. Send native
// visibility changes immediately and align the tab strip once per frame.
function revealCurrent() {
  if (pendingScroll) return;
  pendingScroll = requestAnimationFrame(() => {
    pendingScroll = 0;
    tabNodes
      .get(current)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
function livePanel() {
  return (
    popup === "transfers" ||
    (!!current?.url &&
      [
        "overview",
        "menu",
        "shield",
        "dark",
        "context",
        "prompt",
        "tab",
      ].includes(popup))
  );
}
function layout(reuseHeight = false) {
  if (!reuseHeight || !toolbarHeight) toolbarHeight = $("header").offsetHeight;
  const peer = pair?.find((t) => t !== current);
  const downloadsOpen = popup === "transfers";
  const live = livePanel();
  const hide = busy() && !live;
  send(
    "show",
    hide || !current.url ? 0 : current.id,
    contentOffset(),
    toolbarHeight,
    hide ? 0 : peer?.id || 0,
    pair?.[1] === current,
    p.splitRatio,
    0,
    live || document.activeElement === field,
  );
  if (downloadsOpen) floating.position($("#pop"));
  else if (live) floating.mirror($("#pop"));
}
const tabNodes = new Map(),
  tabsById = new Map();
let tabSignature = "";
function updateShield() {
  const shield = $("#shield");
  if (shield.dataset.badge === String(current.count)) return;
  shield.dataset.badge = String(current.count);
  shield.innerHTML =
    icon("shield") + (current.count ? "<sup>" + current.count + "</sup>" : "");
}
function trimPrivate(value) {
  const url = new URL(value);
  url.search = "";
  url.hash = "";
  return url.href;
}
function rememberUrl(value) {
  if (privateMode) return false;
  return (
    p.remember &&
    (!p.historySkip || !domains(p.historySkip).includes(host(value)))
  );
}
function displayAddress() {
  if (!current.url) return "";
  if (p.fullAddress) return current.url;
  const url = new URL(current.url);
  return p.showOrigin ? url.origin : url.host.replace(/^www\./, "");
}
function updateCaption() {
  $("#pageName").textContent =
    current.title || host(current.url) || tr("Start Page");
}
function refreshAddress() {
  updateCaption();
  const idn =
    p.showIDN &&
    current.url.includes("xn--") &&
    here()
      .split(".")
      .some((part) => part.startsWith("xn--"));
  field.placeholder = lanternSearch(p.engine)
    ? p.engine
    : tr("Search or enter website name");
  $("#address").classList.toggle("idnWarn", !!idn);
  $("#address").title = idn
    ? "Internationalized hostname shown in ASCII. Check the spelling before continuing."
    : "";
  $("#address").classList.toggle(
    "httpWarn",
    p.highlightHttp && current.url.startsWith("http://"),
  );
  splitBar();
  if (document.activeElement !== field) field.value = displayAddress();
  updateShield();
  $("#bar [data-act=translate]").setAttribute(
    "aria-disabled",
    String(!current.url && !$("#bar").classList.contains("arranging")),
  );
  const toggleButton = $("#bar [data-act=bookmark]");
  toggleButton.classList.toggle("selected", side);
  toggleButton.setAttribute("aria-expanded", String(side));
  toggleButton.setAttribute("aria-controls", "libraryPanel");
}
function createTabNode(t) {
  const temp = document.createElement("template");
  temp.innerHTML =
    '<div class="tab ' +
    (current === t ? "current" : "") +
    '" data-slot="' +
    t.id +
    '"><button class="tabName" data-tab="' +
    t.id +
    '" title="' +
    esc(t.url || (t.localTerm ? t.title : tr("Start Page"))) +
    '">' +
    (p.tabIcons ? (t.url ? logo({ url: t.url }, true) : icon("home")) : "") +
    '<span class="clip">' +
    (t.sleep ? "◌ " : "") +
    esc(t.title || host(t.url) || tr("Start Page")) +
    '</span></button><button data-close="' +
    t.id +
    '" title="' +
    tr("Close tab") +
    '" aria-label="' +
    tr("Close tab") +
    '">' +
    icon("close") +
    "</button></div>";
  const node = temp.content.firstElementChild;
  tabNodes.set(t, node);
  tabsById.set(t.id, t);
  node.source = t.url;
  node.label = t.title;
  node.asleep = t.sleep;
  node.draggable = p.dragTabs;
  return node;
}
function updateBar() {
  document.documentElement.classList.toggle("onlyTab", tabs.length === 1);
  refreshAddress();
  const compact = p.tabs === "Compact";
  const target = $(vertical() ? "#stack" : compact ? "#compact" : "#tabs");
  const mode = [p.tabs, p.tabIcons, p.iconMode].join("/");
  const reset = tabSignature !== mode;
  const previous = target.querySelector(".current");
  if (reset) {
    $("#tabs").hidden = compact || vertical();
    $("#stack").replaceChildren();
    $("#compact").replaceChildren();
    $("#tabs").innerHTML =
      compact || vertical() ? "" : btn("new", "New tab", "new");
    tabSignature = mode;
  }
  // Preserve buttons, focus and scroll offsets when other tabs change.
  const alive = new Set(tabs);
  for (const [t, node] of tabNodes)
    if (!alive.has(t) || reset) {
      node.remove();
      tabNodes.delete(t);
      tabsById.delete(t.id);
    }
  let anchor = target.firstElementChild;
  for (const t of tabs) {
    let node = tabNodes.get(t);
    if (!node) {
      node = createTabNode(t);
    } else if (
      node.source !== t.url ||
      node.label !== t.title ||
      node.asleep !== t.sleep
    ) {
      const name = node.querySelector(".tabName");
      if (node.source !== t.url) {
        name.title = t.url || tr("Start Page");
        if (p.tabIcons) {
          const label = name.querySelector(".clip");
          name.innerHTML = t.url ? logo({ url: t.url }, true) : icon("home");
          name.append(label);
        }
      }
      name.querySelector(".clip").textContent =
        (t.sleep ? "◌ " : "") + (t.title || host(t.url) || tr("Start Page"));
      node.source = t.url;
      node.label = t.title;
      node.asleep = t.sleep;
    }
    if (node.draggable !== p.dragTabs) node.draggable = p.dragTabs;
    if (node.classList.contains("pinned") !== !!t.pinned) {
      node.classList.toggle("pinned", !!t.pinned);
      if (t.pinned)
        node.insertAdjacentHTML(
          "afterbegin",
          '<i class="pinMark" title="Pinned">' + icon("pin") + "</i>",
        );
      else node.querySelector(".pinMark")?.remove();
    }
    node.classList.toggle("current", current === t);
    if (node !== anchor) target.insertBefore(node, anchor);
    anchor = node.nextElementSibling;
  }
  railSummary();
  const active = tabNodes.get(current);
  if (active !== previous) revealCurrent();
}
function draw(reuseHeight = false) {
  if (
    pair &&
    (!pair.includes(current) || pair.some((t) => !tabs.includes(t) || !t.url))
  )
    pair = null;
  document.body.classList.toggle(
    "browsing",
    !!current.url && platform !== "linux",
  );
  updateBar();
  $("aside").hidden = !side;
  if (side) library();
  else $("aside").replaceChildren();
  $("main").hidden = !!current.url && !busy();
  $("#start").hidden = $("#gallery").hidden = !!current.url;
  if (!current.url) start();
  else if ($("#start").firstChild) {
    $("#start").replaceChildren();
    $("#start").previousMarkup = null;
  }
  layout(reuseHeight === true);
}
let recentlyClosed = [],
  engineVersion = "",
  version = "4.1.0",
  noteTimer;
const logoHTML =
  '<svg class="brand" role="img" aria-label="Lantern" viewBox="0 0 128 128" style="stroke:none"><rect width="128" height="128" rx="31" fill="#15161b"/><g fill="#ffae45"><path d="M47 41V31a17 17 0 0 1 34 0v10h-5V31a12 12 0 0 0-24 0v10zM46 38h3v-6h30v6h3l11 9q2 4-3 4H37q-5 0-3-4zM41 54h6l-8 28 6 13h-6l-6-13zm46 0h-6l8 28-6 13h6l6-13zM39 97h50q3 0 4 3l3 6q1 4-4 4H36q-5 0-4-4l3-6q1-3 4-3z"/><path fill-rule="evenodd" d="M51 54h26l7 27-6 12H50l-6-12zm13 6-3 10-11 3 11 3 3 11 3-11 11-3-11-3z"/></g></svg>';
let clockKey = "",
  clockTime = "",
  clockDate = "";
let timerEnd = 0,
  timerSeconds = 0,
  timerHandle;
function tick() {
  if (timerEnd) {
    timerSeconds = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
    if (!timerSeconds) {
      clearInterval(timerHandle);
      timerEnd = 0;
      db.sessions = db.focusDay === day() ? db.sessions + 1 : 1;
      db.focusDay = day();
      save();
      if ($("#focusProgress")) $("#focusProgress").innerHTML = focusProgress();
      notice("Focus session complete");
    }
  }
  const label = $("#focusTime");
  if (!label) return;
  const left = timerSeconds || p.focusMinutes * 60;
  label.textContent =
    String(Math.floor(left / 60)).padStart(2, "0") +
    ":" +
    String(left % 60).padStart(2, "0");
  $("#focusAction").textContent = tr(
    timerEnd ? "Pause" : timerSeconds ? "Resume" : "Start",
  );
}
function focusAction(reset = false) {
  clearInterval(timerHandle);
  if (reset) {
    timerEnd = timerSeconds = 0;
  } else if (timerEnd) {
    tick();
    timerEnd = 0;
  } else {
    timerEnd = Date.now() + (timerSeconds || p.focusMinutes * 60) * 1000;
    timerHandle = setInterval(tick, 1000);
  }
  tick();
}
function clock() {
  const el = $("#time");
  if (!el) return;
  const d = new Date();
  const key = [
    Math.floor(d.valueOf() / 60000),
    p.clockFormat,
    p.dateStyle,
  ].join("/");
  if (key !== clockKey) {
    clockKey = key;
    clockTime = d.toLocaleTimeString(document.documentElement.lang, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: p.clockFormat === "12-hour",
    });
    clockDate = d.toLocaleDateString(
      document.documentElement.lang,
      p.dateStyle === "Numeric"
        ? {}
        : p.dateStyle === "Short"
          ? { weekday: "short", day: "numeric", month: "short" }
          : {
              weekday: "long",
              month: "long",
              day: "numeric",
            },
    );
  }
  if (el.textContent !== clockTime) el.textContent = clockTime;
  $("#date").hidden = !p.dateVisible;
  if ($("#date").textContent !== clockDate) $("#date").textContent = clockDate;
}
function links(list, kind) {
  return list
    .slice(0, p.maxLinks)
    .map(
      (b, i) =>
        '<div class="linkrow"><button data-url="' +
        esc(b.url) +
        '" title="' +
        esc(b.url) +
        '"><span class="clip">' +
        esc(b.title || host(b.url)) +
        "</span></button>" +
        (kind === "reading"
          ? '<button data-unread="' +
            i +
            '" title="Remove from reading list">×</button>'
          : "") +
        "</div>",
    )
    .join("");
}
const visitHosts = new WeakMap();
function historyHost(entry) {
  if (!visitHosts.has(entry)) visitHosts.set(entry, host(entry.url));
  return visitHosts.get(entry);
}
function start() {
  $("#start").classList.toggle("localPage", !!current.localTerm);
  $("#gallery").hidden = !!current.localTerm;
  if (current.web) return privateWeb.render();
  if (current.localTerm) return localSearch.render();
  if (privateMode) return incognitoStart();
  if (safariHomeActive() && !p.safariWidgets) return renderCoast("");
  const tiles = (items, tail = "") =>
    '<div class="grid">' +
    items
      .map(
        (x, i) =>
          '<div class="favWrap"><button class="tile" data-url="' +
          esc(x.url) +
          '" ' +
          (items === db.bookmarks ? 'data-fav="' + i + '"' : "") +
          ' title="' +
          esc(x.title || x.url) +
          '">' +
          logo(x) +
          '<span class="clip">' +
          esc(x.title || host(x.url)) +
          "</span></button>" +
          (items === db.bookmarks
            ? '<button class="editFav" aria-label="Edit ' +
              esc(x.title) +
              '" data-edit="' +
              i +
              '">•••</button>'
            : "") +
          "</div>",
      )
      .join("") +
    tail +
    "</div>";
  const counts = new Map();
  if (
    !safariHomeActive() &&
    p.frequent &&
    (p.homeStyle !== "Still" || expanded)
  )
    for (const x of db.history) {
      const h = historyHost(x);
      if (!counts.has(h))
        counts.set(h, { url: x.url, title: h.replace(/^www\./, ""), n: 0 });
      counts.get(h).n++;
    }
  const recent = [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, p.maxLinks);
  const hero =
    '<div class="hero"><div>' +
    (p.logoVisible ? logoHTML : "") +
    "<div><h1>" +
    esc(p.greeting || "Lantern") +
    "</h1><span>" +
    esc(p.greeting ? "Lantern" : "") +
    "</span></div></div>" +
    (p.clock
      ? '<div class="clock"><strong id="time"></strong><span id="date"></span></div>'
      : "") +
    "</div>";
  const search = p.homeSearch
    ? '<label class="homesearch">' +
      icon("search") +
      '<input autocomplete="off" spellcheck="false" id="homeSearch" placeholder="' +
      esc(
        document.documentElement.lang === "en"
          ? "Search with " + p.engine + " or enter a website"
          : tr("Search or enter website name"),
      ) +
      '"><button data-act="submitHome" title="Go">' +
      icon("forward") +
      "</button></label>"
    : "";
  const favorites = p.favorites
    ? p.homeStyle === "Orbit"
      ? tiles(
          db.bookmarks,
          '<button class="tile addSite" data-act="addFavorite" title="Add shortcut"><span class="logo">' +
            icon("new") +
            '</span><span class="clip">Add site</span></button>',
        )
      : '<div class="spread"><h2>' +
        tr("Favorites") +
        "</h2>" +
        action("addFavorite", "Add", "new") +
        "</div>" +
        tiles(db.bookmarks)
    : "";
  const card = (i, title, body, a = "") =>
    '<section class="widget"><div class="widgethead">' +
    icon(i) +
    "<h3>" +
    esc(tr(title)) +
    "</h3>" +
    (a ? btn(a, "Open " + title, "forward") : "") +
    "</div>" +
    body +
    "</section>";
  const blocked = p.report
    ? card(
        "shield",
        "Privacy Report",
        '<strong class="metric" data-today>' +
          today() +
          "</strong><p>" +
          tr("Blocked today") +
          " · <span data-total>" +
          db.total +
          "</span> all time</p>",
        "privacy",
      )
    : "";
  const note = p.notes
    ? card(
        "note",
        "Quick Note",
        '<textarea id="note" aria-label="Quick note" maxlength="4000" placeholder="Write a note on this device…">' +
          esc(db.note) +
          "</textarea>",
      )
    : "";
  const reading =
    p.reading && (!p.hideEmpty || db.reading.length)
      ? card(
          "bookmark",
          "Reading List",
          links(db.reading, "reading") ||
            "<p>Use Save for Later in the menu to keep a page here.</p>",
        )
      : "";
  const closed =
    p.closed && (!p.hideEmpty || recentlyClosed.length)
      ? card(
          "history",
          "Recently Closed",
          links(recentlyClosed) ||
            "<p>Closed tabs will appear here during this session.</p>",
          recentlyClosed.length ? "reopen" : "",
        )
      : "";
  const history =
    p.recent && (!p.hideEmpty || db.history.length)
      ? card(
          "history",
          "Recent Visits",
          links(db.history) || "<p>Your latest visits will appear here.</p>",
          "sidebar",
        )
      : "";
  const performance =
    p.tabStats && (!p.hideEmpty || tabs.length > 1)
      ? card(
          "sidebar",
          "Tab Activity",
          '<strong class="metric" id="tabCounts">' +
            tabs.filter((t) => t.url && !t.sleep).length +
            '</strong><p>Loaded · <span id="sleepCounts">' +
            tabs.filter((t) => t.sleep).length +
            "</span> sleeping</p>",
          "performance",
        )
      : "";
  const timer = p.focusTimer
    ? card(
        "history",
        "Focus Timer",
        '<strong class="metric" id="focusTime"></strong><div class="timerButtons"><button id="focusAction" data-act="focusStart">Start</button><button data-act="focusReset">Reset</button></div>',
      )
    : "";
  const parts = {
    Privacy: blocked,
    Reading: reading,
    Note: note,
    Closed: closed,
    History: history,
    Timer: timer,
    Activity: performance,
  };
  if (p.homeStyle !== "Still" || expanded) extras(card, parts);
  if (safariHomeActive()) parts.Privacy = parts.Closed = "";
  const widgets = cardSequence()
    .map((k) =>
      parts[k]
        ? parts[k]
            .replace(
              'class="widget"',
              'class="widget" data-place="' + placement(k) + '"',
            )
            .replace("<h3>", () => positionPicker(k, true) + "<h3>")
        : "",
    )
    .join("");
  const shelf =
    p.showSets && db.collections.length
      ? '<div class="setShelf"><h2>Saved sets</h2>' +
        db.collections
          .slice(0, 5)
          .map(
            (set, i) =>
              '<button data-restore-set="' +
              i +
              '">' +
              icon("overview") +
              '<span class="clip">' +
              esc(set.name) +
              "</span><small>" +
              set.urls.length +
              "</small></button>",
          )
          .join("") +
        "</div>"
      : "";
  const cards = widgets ? '<div class="widgets">' + widgets + "</div>" : "";
  if (safariHomeActive()) return renderCoast(cards);
  const freq =
    p.frequent && recent.length
      ? "<h2>" + tr("Frequently Visited") + "</h2>" + tiles(recent)
      : "";
  const panel = $("#start");
  const content = homeBody({
    hero,
    search,
    shelf,
    favorites,
    cards,
    freq,
  });
  // Closing a menu should preserve drafts, focus and scroll positions.
  if (!panel.firstChild || panel.previousMarkup !== content) {
    const drafts = new Map(
      [...panel.querySelectorAll("#taskText,#homeSearch,#eventForm input")].map(
        (el) => [el.id || el.getAttribute("aria-label"), el.value],
      ),
    );
    panel.innerHTML = content;
    panel.previousMarkup = content;
    for (const input of panel.querySelectorAll(
      "#taskText,#homeSearch,#eventForm input",
    )) {
      const key = input.id || input.getAttribute("aria-label");
      if (drafts.has(key)) input.value = drafts.get(key);
    }
  }
  clock();
  tick();
}
// Coordinates stay in the same logical pixels as the native website bounds.
// Above a website the limited, disposable child view forwards button indices
// only. The start page uses the original DOM and needs no additional WebView.
const floating = (() => {
  let serial = 0,
    target,
    pending,
    frame,
    ghost;
  const motion = () =>
    p.animations && p.motionSpeed !== "Instant" && !reduceMotion.matches
      ? p.motionSpeed === "Relaxed"
        ? 245
        : 175
      : 0;
  function animate(el, closing = false) {
    ghost?.remove();
    const duration = motion();
    if (
      !duration ||
      !el.animate ||
      el.hidden ||
      (current.url && el.id !== "libraryPanel")
    )
      return;
    const library = el.id === "libraryPanel";
    let view = el;
    if (closing) {
      const r = el.getBoundingClientRect();
      view = ghost = el.cloneNode(true);
      if (!library) view.classList.add("leavingDownloads");
      view.removeAttribute("id");
      view.querySelectorAll("[id]").forEach((n) => {
        if (!library && ["transferList", "transferEmpty"].includes(n.id))
          n.classList.add("leaving" + n.id);
        n.removeAttribute("id");
      });
      view.inert = true;
      view.classList.add("leavingPanel");
      Object.assign(view.style, {
        position: "fixed",
        left: r.left + "px",
        top: r.top + "px",
        width: r.width + "px",
        height: r.height + "px",
        pointerEvents: "none",
        zIndex: 98,
      });
      document.body.append(view);
      view.scrollTop = el.scrollTop;
      if (!library)
        view.querySelector(".leavingtransferList").scrollTop =
          $("#transferList").scrollTop;
    }
    const a = view.animate(
      [
        {
          opacity: 0,
          transform: library
            ? "translateX(-18px)"
            : "translateY(-7px) scale(.985)",
        },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: closing ? Math.min(duration, 140) : duration,
        direction: closing ? "reverse" : "normal",
        easing: closing ? "ease-in" : "cubic-bezier(.2,.8,.2,1)",
      },
    );
    if (closing) a.onfinish = a.oncancel = () => view.remove();
    return a;
  }
  function hide(el) {
    if (document.body.dataset.mirror === el.id)
      delete document.body.dataset.mirror;
    if (pending === el) {
      cancelAnimationFrame(frame);
      pending = null;
    }
    if (target === el) {
      target = null;
      send("unfloat");
    }
  }
  function position(el) {
    if (!el || el.hidden) return;
    const downloads = el.id === "pop";
    const anchor = downloads
      ? $('#bar [data-act="transfers"]')
      : completion.anchor();
    if (!anchor?.isConnected) return downloads ? dismiss() : completion.close();
    const r = anchor.getBoundingClientRect();
    const minY = toolbarHeight || $("header").offsetHeight;
    const width = Math.min(innerWidth - 20, downloads ? 374 : r.width);
    // Anchor to the control, even when a separate tab row is underneath.
    let y = r.bottom + 5;
    const x = Math.max(
      10,
      Math.min(innerWidth - width - 10, r.left + (r.width - width) / 2),
    );
    const above =
      anchor.classList.contains("homesearch") &&
      r.top > innerHeight - y &&
      innerHeight - y < 240;
    if (above) y = r.top - 5;
    Object.assign(el.style, {
      left: Math.round(x) + "px",
      width: Math.round(width) + "px",
      top: above ? "auto" : Math.round(y) + "px",
      bottom: above ? Math.round(innerHeight - y) + "px" : "auto",
      maxHeight:
        Math.max(
          40,
          Math.min(
            downloads ? 460 : 380,
            (above ? y - minY : innerHeight - y) - 10,
          ),
        ) + "px",
    });
    mirror(el);
  }
  function mirror(el) {
    if (!current.url) return hide(el);
    document.body.dataset.mirror = el.id;
    pending = el;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      pending = null;
      if (el.hidden || !current.url || (el.id === "pop" && !livePanel()))
        return;
      const rect = el.getBoundingClientRect(),
        root = document.documentElement;
      target = el;
      send("float", {
        kind: el.id,
        id: ++serial,
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        w: Math.ceil(rect.width),
        h: Math.ceil(rect.height),
        ...(document.body.hasAttribute("data-clip-flyouts")
          ? {
              radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
            }
          : {
              html: el.outerHTML,
              search: popup === "overview",
              theme: root.className,
              style: root.style.cssText,
              lang: root.lang,
              classes: document.body.className,
              motion: motion(),
            }),
      });
    });
  }
  function action(id, index) {
    if (!target || target.hidden || id !== serial || pending) return;
    if (index === -1) return outside();
    const control = target.querySelectorAll(
      'button,input[type="checkbox"],option',
    )[index];
    if (control?.tagName === "OPTION") {
      const select = control.parentElement;
      select.selectedIndex = control.index;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    } else control?.click();
  }
  function outside() {
    completion.close();
    if (current.url && document.activeElement !== field)
      field.value = displayAddress();
    if (livePanel()) dismiss(true);
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        livePanel() &&
        !e.target.closest("#pop") &&
        e.target.closest("[data-act]")?.dataset.act !== popup
      )
        dismiss();
      if (!e.target.closest("#suggest,#url,#homeSearch")) completion.close();
    },
    true,
  );
  window.addEventListener("resize", () => {
    if (popup === "transfers") position($("#pop"));
    else if (livePanel()) mirror($("#pop"));
    if (!$("#suggest").hidden) position($("#suggest"));
  });
  $("main").addEventListener(
    "scroll",
    () => {
      if (completion.anchor()?.classList.contains("homesearch"))
        completion.close();
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    if (
      document.body.hasAttribute("data-clip-flyouts") &&
      livePanel() &&
      current.url &&
      !$("#pop").hidden
    )
      mirror($("#pop"));
  }).observe($("#pop"));
  return { animate, hide, position, mirror, action, outside };
})();

// The Local index is per-window. Cache normalization by object, never a copy of
// the profile. A deleted bookmark or cleared visit stops matching immediately.
const localSearch = (() => {
  const directory = [
    ["Wikipedia", "en.wikipedia.org", "encyclopedia reference knowledge wiki"],
    [
      "OpenStreetMap",
      "www.openstreetmap.org",
      "maps geography places directions",
    ],
    ["GitHub", "github.com", "development code software projects repositories"],
    [
      "MDN Web Docs",
      "developer.mozilla.org",
      "javascript programming html css api web development",
    ],
    ["Rust", "rust-lang.org", "programming language cargo systems development"],
    [
      "Khan Academy",
      "www.khanacademy.org",
      "learning education mathematics courses",
    ],
    ["NASA", "www.nasa.gov", "science space planets astronomy"],
    ["Project Gutenberg", "www.gutenberg.org", "free books reading literature"],
    ["Wikimedia Commons", "commons.wikimedia.org", "media photos images"],
    [
      "Internet Archive",
      "archive.org",
      "library books wayback machine history",
    ],
    ["Wiktionary", "en.wiktionary.org", "language dictionary definitions"],
    ["Servo", "servo.org", "browser engine rust web development"],
  ].map(([title, domain, tags]) => ({
    title,
    url: "https://" + domain + "/",
    tags,
  }));
  const index = new WeakMap();
  const fold = (value) =>
    value
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/ł/g, "l");
  function entry(item, builtIn) {
    let cached = index.get(item);
    const title = String(item.title || "");
    if (cached?.url === item.url && cached?.title === title) return cached;
    const url = safeUrl(item.url);
    if (!url) return;
    const domain = host(url).replace(/^www\./, "");
    const name = fold(title),
      target = fold(domain);
    cached = {
      url,
      title,
      domain,
      name,
      target,
      hay: name + " " + fold(url) + (builtIn ? " " + item.tags : ""),
    };
    index.set(item, cached);
    return cached;
  }
  function find(text, limit, scope = "all") {
    const q = fold(text.trim()).slice(0, 512),
      words = q.split(/\s+/);
    const sources = [["overview", tr("Open tabs"), tabs, 60]];
    if (!privateMode) {
      sources.push(
        ["bookmark", tr("Bookmarks"), db.bookmarks, 48],
        ["reading", tr("Save for Later"), db.reading, 36],
      );
      if (p.remember) sources.push(["history", tr("History"), db.history, 15]);
    }
    sources.push(["directory", "Directory", directory, 0]);
    const hits = new Map();
    for (const [key, label, items, boost] of sources) {
      if (scope !== "all" && key !== scope) continue;
      for (const item of items) {
        if (!item?.url) continue;
        const e = entry(item, key === "directory");
        if (!e || !words.every((w) => e.hay.includes(w))) continue;
        const score =
          boost +
          (e.name === q || e.target === q
            ? 120
            : e.name.startsWith(q) || e.target.startsWith(q)
              ? 65
              : e.name.includes(q)
                ? 30
                : 0);
        const prev = hits.get(e.url);
        if (prev) continue; // Prefer the open tab, then the saved title over a visit.
        hits.set(e.url, {
          title: e.title || e.domain,
          url: e.url,
          kind:
            key === "overview"
              ? key
              : key === "directory"
                ? "search"
                : "bookmark",
          tab: key === "overview" ? item : null,
          detail: label,
          score,
        });
      }
    }
    return {
      hits: [...hits.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, limit),
      count: hits.size,
      sources,
    };
  }
  function open(text) {
    if (text.length > 512)
      return notice("Use 512 characters or fewer for Lantern Local.");
    if (current.url || (p.newSearch && !current.localTerm)) add("");
    delete current.web;
    current.localTerm = text;
    current.localScope = "all";
    current.title = LOCAL_ENGINE;
    selectTab(current);
    $("main").scrollTop = 0;
  }
  function render() {
    const panel = $("#start");
    panel.previousMarkup = null;
    const scope = current.localScope,
      { hits, count, sources } = find(current.localTerm, 50, scope);
    const filters = [["all", "All"], ...sources]
      .map(
        ([key, label]) =>
          '<button data-scope="' +
          key +
          '" aria-pressed="' +
          (key === scope) +
          '">' +
          esc(label) +
          "</button>",
      )
      .join("");
    panel.innerHTML =
      '<section class="localResults"><div class="localBrand">' +
      logoHTML +
      'Lantern Local <span>Alpha</span><button data-act="start" title="' +
      esc(tr("Start Page")) +
      '">' +
      icon("home") +
      "</button></div>" +
      '<label class="homesearch">' +
      icon("search") +
      '<input id="localInput" aria-label="Search on this device" maxlength="512" autocomplete="off" spellcheck="false"><button id="localRun" title="Search on this device">' +
      icon("forward") +
      "</button></label>" +
      '<div class="localSources">' +
      filters +
      '</div><p role="status">' +
      (count > 50
        ? "Top 50 of " + count
        : count === 1
          ? "1 result"
          : count + " results") +
      " · On this device only</p>" +
      (hits
        .map(
          (hit) =>
            '<button class="localHit" ' +
            (hit.tab
              ? 'data-tab="' + hit.tab.id
              : 'data-url="' + esc(hit.url)) +
            '">' +
            icon(hit.kind) +
            '<span><b dir="auto">' +
            esc(hit.title) +
            '</b><small dir="ltr">' +
            esc(hit.url) +
            "</small></span><em>" +
            esc(hit.detail) +
            "</em>" +
            icon("forward") +
            "</button>",
        )
        .join("") ||
        '<div class="localEmpty"><strong>No matches here</strong><p>Try fewer words or choose another source. Lantern Local searches saved titles and addresses and a small directory of websites.</p></div>') +
      "<p>Queries stay in this tab. Opening a website connects to that site.</p></section>";
    const input = $("#localInput");
    input.value = current.localTerm;
    const run = () => {
      if (input.value.trim()) open(input.value.trim());
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        run();
      }
    };
    $("#localRun").onclick = run;
    for (const button of panel.querySelectorAll("[data-scope]"))
      button.onclick = () => {
        current.localScope = button.dataset.scope;
        render();
        panel
          .querySelector('[data-scope="' + current.localScope + '"]')
          .focus({ preventScroll: true });
      };
  }
  return { find, open, render };
})();

// Only explicit submissions from the trusted browser shell start a lookup.
// Tab properties never enter the profile, which persists just session URLs.
const privateWeb = (() => {
  let sequence = 0;
  const errors = {
    limited:
      "DuckDuckGo asked for verification or limited searches. Try again later.",
    network:
      "The search service could not be reached. Check the connection and try again.",
    unavailable: "DuckDuckGo returned an unreadable response. Try again later.",
    busy: "Other searches are still finishing. Try again shortly.",
    invalid: "Enter a search of up to 512 characters.",
    disabled: "Web search is disabled by the search engine or site settings.",
  };
  function open(term) {
    if (p.engine !== WEB_ENGINE) return notice(errors.disabled);
    if (!term || term.length > 512 || /[\x00-\x1f\x7f]/.test(term))
      return notice(errors.invalid);
    if (/^!\S+\s/.test(term))
      return notice("Remove the ! shortcut to search privately.");
    if (current.url || (p.newSearch && !current.localTerm)) add("");
    const id = ++sequence;
    current.web = { id, loading: true };
    current.localTerm = term;
    current.localScope = "all";
    current.title = WEB_ENGINE;
    selectTab(current);
    $("main").scrollTop = 0;
    send("privateWeb", id, term);
  }
  function receive(id, hits, error) {
    const tab = tabs.find((t) => t.web?.id === id);
    if (!tab || !tab.web.loading || p.engine !== WEB_ENGINE) return;
    tab.web = { id, error, hits: Array.isArray(hits) ? hits.slice(0, 12) : [] };
    if (tab === current && $("#webBody")) fill();
  }
  function fill() {
    const area = $("#webBody"),
      { loading, hits, error } = current.web;
    area.setAttribute("aria-busy", String(!!loading));
    if (loading) {
      area.innerHTML =
        '<div class="webStatus" role="status">Searching the web…</div>';
      return;
    }
    if (error || !hits?.length) {
      area.innerHTML =
        '<div class="webStatus" role="status"><b>' +
        (error ? "Search unavailable" : "No web results") +
        "</b><p>" +
        (error
          ? errors[error] || errors.unavailable
          : "Try a shorter phrase or different keywords.") +
        "</p></div>";
      return;
    }
    area.replaceChildren();
    for (const hit of hits) {
      const url = safeUrl(hit?.url);
      if (!url || !hit.title) continue;
      const link = document.createElement("button");
      link.className = "webHit";
      link.dataset.url = url;
      link.title = url;
      link.innerHTML =
        '<small dir="ltr"></small><b dir="auto"></b><span dir="auto"></span>';
      link.children[0].textContent = new URL(url).hostname;
      link.children[1].textContent = hit.title;
      link.children[2].textContent = hit.snippet || "";
      area.append(link);
    }
  }
  function render() {
    const panel = $("#start");
    panel.previousMarkup = null;
    panel.innerHTML =
      '<section class="localResults webResults"><div class="localBrand">' +
      logoHTML +
      'Private Web <span>Alpha</span><button data-act="start" title="' +
      esc(tr("Start Page")) +
      '">' +
      icon("home") +
      "</button></div>" +
      '<label class="homesearch">' +
      icon("search") +
      '<input autocomplete="off" spellcheck="false" maxlength="512" id="webInput" aria-label="Search the web"><button id="webRun" title="Search the web">' +
      icon("forward") +
      "</button></label>" +
      '<div class="webMeta">' +
      icon("shield") +
      "<details><summary>Web results from DuckDuckGo</summary><p>DuckDuckGo receives the submitted words and can see your connection’s IP address. Lantern sends no browser cookies, profile, history or drafts with the search. Opening a result connects you to the website in a new tab using your usual browsing settings.</p></details></div>" +
      '<div id="webBody" aria-live="polite"></div></section>';
    const input = $("#webInput");
    input.value = current.localTerm;
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        completion.submit(input);
      }
    };
    $("#webRun").onclick = () => completion.submit(input);
    fill();
  }
  function reset() {
    // Do not leave an old online form active after switching to an offline engine.
    if (!p || p.engine === WEB_ENGINE) return;
    for (const tab of tabs)
      if (tab.web) {
        delete tab.web;
        delete tab.localTerm;
        delete tab.localScope;
        tab.title = "";
      }
  }
  return { open, render, receive, reset };
})();

const completion = (() => {
  const box = $("#suggest");
  let input,
    rows = [],
    index = -1,
    timer,
    seq = 0,
    waiting = false,
    typed = "";
  const enabled = () => !privateMode && p.remember && p.recentSearches;
  const validText = (s) =>
    typeof s === "string" &&
    s.length <= 160 &&
    s.trim() &&
    !/[\x00-\x1f\x7f]/.test(s);
  function clean() {
    db.searches =
      enabled() && Array.isArray(db.searches)
        ? db.searches.filter(validText).slice(0, 20)
        : [];
  }
  function cancel() {
    seq++;
    clearTimeout(timer);
    if (waiting) send("cancelSuggest");
    waiting = false;
  }
  function conceal() {
    floating.hide(box);
    box.hidden = true;
    box.replaceChildren();
    input?.setAttribute("aria-expanded", "false");
    input?.removeAttribute("aria-activedescendant");
  }
  function close() {
    if (!input) return;
    cancel();
    conceal();
    input = null;
    typed = "";
    rows = [];
    index = -1;
  }
  function submit(node, text = node.value) {
    let query;
    const url = address(text, p, (s) => (query = s));
    close();
    if (query && lanternSearch(p.engine)) {
      node.blur();
      return p.engine === WEB_ENGINE
        ? privateWeb.open(query)
        : localSearch.open(query);
    }
    if (!url)
      return notice("Enter a search or an HTTP(S) URL without credentials");
    if (enabled() && validText(query) && rememberUrl(url)) {
      db.searches = [
        query,
        ...db.searches.filter((s) => s.toLowerCase() !== query.toLowerCase()),
      ].slice(0, 20);
      save();
    }
    node.blur();
    go(url, p.newSearch);
  }
  function choose(i) {
    const row = rows[i];
    if (!input || !row) return;
    if (row.query) return submit(input, row.query);
    const node = input;
    close();
    node.blur();
    if (row.tab && tabs.includes(row.tab)) return selectTab(row.tab);
    go(row.url, p.newSearch);
  }
  function render() {
    if (!rows.length) return conceal();
    const opening = box.hidden;
    if (index < 0) box.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
    box.innerHTML = rows
      .map(
        ({ title, kind, detail }, i) =>
          '<div class="resultLine"><button role="option" aria-selected="' +
          (index === i) +
          '" tabindex="-1" id="option' +
          i +
          '" data-result="' +
          i +
          '">' +
          icon(kind) +
          '<span dir="auto">' +
          esc(title) +
          "</span><small>" +
          esc(detail) +
          "</small></button>" +
          (kind === "history"
            ? '<button tabindex="-1" aria-label="' +
              esc(tr("Remove")) +
              '" data-forget="' +
              i +
              '">' +
              icon("close") +
              "</button>"
            : "") +
          "</div>",
      )
      .join("");
    box.hidden = false;
    floating.position(box);
    if (opening) floating.animate(box);
  }
  function update(node, focus = false) {
    if (busy() || !node.isConnected || (!p.suggestions && !enabled()))
      return close();
    if (input === node) {
      cancel();
      rows = [];
      index = -1;
      node.removeAttribute("aria-activedescendant");
    } else close();
    input = node;
    typed =
      focus && node === field && node.value === current.url
        ? ""
        : node.value.trim();
    const key = typed.toLowerCase();
    if (lanternSearch(p.engine)) {
      if (p.suggestions && key && key.length <= 160) {
        rows = localSearch.find(typed, 6).hits;
        let query;
        address(typed, p, (s) => (query = s));
        if (query)
          rows.unshift({
            kind: "search",
            query,
            title: query,
            detail:
              p.engine === WEB_ENGINE
                ? "Private Web · DuckDuckGo"
                : LOCAL_ENGINE,
          });
      }
      return render();
    }
    const seen = new Set();
    if (enabled())
      for (const query of db.searches) {
        if (!query.toLowerCase().includes(key)) continue;
        rows.push({
          kind: "history",
          query,
          title: query,
          detail: tr("History"),
        });
        seen.add(query.toLowerCase());
        if (rows.length === (key ? 3 : 6)) break;
      }
    if (p.suggestions && key && key.length <= 160) {
      for (const list of [tabs, db.bookmarks]) {
        for (const item of list) {
          if (rows.length >= 5) break;
          if (
            !item.url ||
            item === current ||
            seen.has(item.url) ||
            !(item.title + " " + item.url).toLowerCase().includes(key)
          )
            continue;
          if (!safeUrl(item.url)) continue;
          seen.add(item.url);
          const tab = list === tabs ? item : null;
          rows.push({
            tab,
            url: item.url,
            kind: tab ? "overview" : "bookmark",
            title: item.title || host(item.url),
            detail: host(item.url),
          });
        }
      }
      // Even offline, show where a query will go. Never offer a search
      // action for direct addresses or credentials.
      let query;
      if (
        !rows.length &&
        address(typed, p, (s) => (query = s)) &&
        query &&
        !query.startsWith("!")
      ) {
        rows.push({ kind: "search", query, title: query, detail: p.engine });
      }
      if (
        !privateMode &&
        p.onlineSuggest &&
        /^[\p{L}\p{N} '-]{2,120}$/u.test(typed) &&
        key !== "localhost"
      ) {
        const ticket = seq;
        timer = setTimeout(() => {
          if (
            ticket !== seq ||
            !input ||
            lanternSearch(p.engine) ||
            !p.onlineSuggest ||
            !p.suggestions ||
            privateMode
          )
            return;
          waiting = true;
          send("suggest", ticket, typed);
        }, 220);
      }
    }
    render();
  }
  function results(ticket, items) {
    if (
      !input ||
      !input.isConnected ||
      !waiting ||
      ticket !== seq ||
      privateMode ||
      lanternSearch(p.engine) ||
      !p.onlineSuggest ||
      !p.suggestions ||
      !Array.isArray(items)
    )
      return;
    waiting = false;
    for (const query of items.slice(0, 5)) {
      if (rows.length >= 8) break;
      if (
        !validText(query) ||
        !/^[\p{L}\p{N} '-]+$/u.test(query) ||
        query.toLowerCase() === "localhost" ||
        rows.some((r) => r.query?.toLowerCase() === query.toLowerCase())
      )
        continue;
      rows.push({ kind: "search", query, title: query, detail: "DuckDuckGo" });
    }
    render();
  }
  box.addEventListener("pointerdown", (e) => e.preventDefault());
  box.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.forget !== undefined) {
      const row = rows[+b.dataset.forget];
      db.searches = db.searches.filter((s) => s !== row.query);
      save();
      update(input, !typed);
    } else choose(+b.dataset.result);
  };
  document.addEventListener("focusin", (e) => {
    if (e.target.matches("#url,#homeSearch")) {
      const node = e.target;
      if (node === input && !box.hidden) return;
      node.setAttribute("role", "combobox");
      node.setAttribute("aria-autocomplete", "list");
      node.setAttribute("aria-controls", "suggest");
      node.setAttribute("aria-expanded", "false");
      update(node, true);
    } else close();
  });
  document.addEventListener("focusout", (e) => {
    if (e.target === input && document.hasFocus()) close();
  });
  document.addEventListener("compositionstart", close);
  document.addEventListener("compositionend", (e) => {
    if (e.target.matches("#url,#homeSearch")) update(e.target);
  });
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        !e.target.matches?.("#url,#homeSearch")
      )
        return;
      if (e.key === "ArrowDown" && box.hidden) update(e.target, true);
      if (box.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "Enter" && index >= 0) choose(index);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        index =
          index < 0
            ? e.key === "ArrowDown"
              ? 0
              : rows.length - 1
            : (index + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
              rows.length;
        input.setAttribute("aria-activedescendant", "option" + index);
        box
          .querySelectorAll("[data-result]")
          .forEach((el, i) =>
            el.setAttribute("aria-selected", String(index === i)),
          );
        $("#option" + index).scrollIntoView({ block: "nearest" });
        floating.position(box);
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  return {
    close,
    update,
    clean,
    submit,
    results,
    anchor: () => input?.parentElement,
  };
})();

function submitHome() {
  completion.submit($("#homeSearch"));
}
const domainBrands = {
  "mail.google.com": "gmail",
  "drive.google.com": "googledrive",
  "maps.google.com": "googlemaps",
  "calendar.google.com": "googlecalendar",
  "chatgpt.com": "openai",
  "developer.mozilla.org": "mdnwebdocs",
  "news.google.com": "googlenews",
  "scholar.google.com": "googlescholar",
  "rust-lang.org": "rust",
  "archive.org": "internetarchive",
  "dev.to": "devdotto",
  "bsky.app": "bluesky",
  "t.me": "telegram",
  "store.steampowered.com": "steam",
};
function autoBrand(url) {
  const h = host(url).replace(/^www\./, "");
  const name = domainBrands[h] || h.split(".")[0];
  window.LanternPacks?.brand(name);
  return Object.hasOwn(brands, name) ? name : "";
}
const goodColor = (c) => /^#[0-9a-f]{6}$/i.test(c);
function logo(x, tiny = false) {
  if (x.mark) window.LanternPacks?.brand(x.mark);
  const key = x.mark || autoBrand(x.url),
    brand = Object.hasOwn(brands, key) ? brands[key] : null;
  const color = goodColor(x.tint)
    ? x.tint
    : brand
      ? "#" + brand[1]
      : goodColor(x.color)
        ? x.color
        : "#506da3";
  const mode = x.mode || p.iconMode;
  const image = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(
    x.image || "",
  );
  const art = image
    ? '<img loading="lazy" decoding="async" alt="" src="' + x.image + '">'
    : brand
      ? '<svg viewBox="0 0 24 24"><path d="' + brand[2] + '"/></svg>'
      : esc(
          (
            x.letter ||
            host(x.url).replace(/^www\./, "")[0] ||
            "•"
          ).toUpperCase(),
        );
  return (
    '<span class="' +
    (tiny ? "mini" : "logo") +
    " art " +
    esc(mode) +
    '" style="--brand:' +
    color +
    '">' +
    art +
    "</span>"
  );
}
let editing = -1,
  draft;
function refreshMark() {
  draft.url =
    safeUrl($("#favUrl").value) || safeUrl("https://" + $("#favUrl").value);
  $("#artPreview").innerHTML = logo(draft);
  const q = $("#markFilter").value.toLowerCase();
  $("#markChoices").innerHTML = ["", ...Object.keys(brands)]
    .filter((k) => !k || brands[k][0].toLowerCase().includes(q))
    .map(
      (k) =>
        '<button type="button" class="' +
        (!draft.image && k === (draft.mark || "") ? "chosen" : "") +
        '" title="' +
        esc(k ? brands[k][0] : "Automatic") +
        '" data-mark="' +
        k +
        '">' +
        (k ? logo({ mark: k, mode: "Original", url: "" }, true) : "Auto") +
        "</button>",
    )
    .join("");
}
function showFavoriteForm(index = -1) {
  window.LanternPacks?.request("catalog");
  editing = index;
  draft = { ...db.bookmarks[index] };
  popup = "favorite";
  const box = $("#pop");
  $("#backdrop").hidden = box.hidden = false;
  box.classList.add("editor");
  box.style.left = "calc(50% - 190px)";
  box.style.top = "max(12px,calc(50% - 262px))";
  box.innerHTML =
    '<div class="spread"><h3>' +
    (index < 0 ? "Add Favorite" : "Edit Favorite") +
    "</h3>" +
    btn("dismiss", "Cancel", "close") +
    '</div><div class="editInfo"><div id="artPreview"></div><div><input id="favTitle" placeholder="Name" maxlength="80"><input id="favUrl" placeholder="Website address" maxlength="2048"></div></div><div class="row"><select id="markStyle">' +
    ["Default", "Original", "Color", "Monochrome", "Outline"]
      .map((s) => "<option>" + s + "</option>")
      .join("") +
    '</select><label>Tint <input id="markTint" type="color"></label>' +
    action("uploadMark", "Upload…") +
    '</div><input id="markFilter" type="search" placeholder="Search ' +
    (window.LanternPacks?.count || Object.keys(brands).length) +
    ' icons"><div id="markChoices"></div><div class="spread">' +
    (index >= 0 ? action("removeFav", "Remove") : "<span></span>") +
    action("storeFavorite", "Save", "bookmark") +
    "</div>";
  $("#favTitle").value = draft.title || "";
  $("#favUrl").value = draft.url || "";
  $("#markStyle").value = draft.mode || "Default";
  $("#markTint").value = draft.tint || draft.color || "#b66d32";
  $("#markStyle").onchange = (e) => {
    draft.mode = e.target.value === "Default" ? "" : e.target.value;
    refreshMark();
  };
  $("#markTint").oninput = (e) => {
    draft.tint = e.target.value;
    draft.mode = $("#markStyle").value = "Color";
    refreshMark();
  };
  $("#markFilter").oninput = $("#favUrl").oninput = burst(() => {
    if ($("#markFilter")) refreshMark();
  });
  $("#markChoices").onclick = (e) => {
    const b = e.target.closest("[data-mark]");
    if (b) {
      draft.mark = b.dataset.mark;
      delete draft.image;
      delete draft.letter;
      refreshMark();
    }
  };
  refreshMark();
  $("#favTitle").focus();
}
function storeFavorite() {
  const s = $("#favUrl").value.trim(),
    url = safeUrl(s) || safeUrl("https://" + s);
  if (!url || !s || (/^[a-z]+:/i.test(s) && !safeUrl(s)))
    return notice("Enter a valid website");
  if (db.bookmarks.some((x, i) => i !== editing && x.url === url))
    return notice("Already in Favorites");
  const next = {
    ...draft,
    url,
    title: $("#favTitle").value.trim() || host(url),
  };
  if (editing < 0) db.bookmarks.push(next);
  else db.bookmarks[editing] = next;
  save();
  dismiss();
}
function uploadMark() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/webp,image/jpeg";
  input.onchange = () => {
    const f = input.files[0];
    if (!f) return;
    if (!input.accept.split(",").includes(f.type) || f.size > 65536)
      return notice("Choose a PNG, JPEG or WebP under 64 KB");
    const reader = new FileReader();
    reader.onload = () => {
      if (
        db.bookmarks.reduce(
          (n, x, i) => n + (i === editing ? 0 : x.image?.length || 0),
          0,
        ) +
          reader.result.length >
        2000000
      )
        return notice("Favorite images have reached the 2 MB limit");
      draft.image = reader.result;
      draft.mode = $("#markStyle").value = "Original";
      refreshMark();
    };
    reader.readAsDataURL(f);
  };
  input.click();
}

// Automatic checks never approve installation.
let releaseUserAction = false,
  releaseState = "idle",
  releaseInfo = "",
  releaseSize = 0;
function releaseCard() {
  if (siteApp || privateMode || !["macos", "windows"].includes(platform))
    return "";
  const available = releaseState === "available";
  const status = {
    idle: "Checks rudy122116/LanternBrowser on GitHub.",
    checking: "Checking GitHub…",
    current: "You’re up to date.",
    available:
      "Lantern " +
      releaseInfo +
      " is available · " +
      (releaseSize / 1048576).toFixed(1) +
      " MB. Save your work. Lantern will close when " +
      (platform === "windows" ? "Setup opens." : "the disk image opens."),
    downloading: "Verifying the download before opening the installer…",
    error: releaseInfo,
  }[releaseState];
  const label = available ? "Update & close" : "Check for updates";
  return (
    '<section class="updateCard" id="softwareUpdate"><div><strong>Lantern updates</strong><small role="status">' +
    esc(status) +
    '</small></div><button data-act="releaseAction" ' +
    (["checking", "downloading"].includes(releaseState) ? "disabled" : "") +
    ">" +
    esc(tr(label)) +
    "</button></section>"
  );
}
function updateAction(auto = false) {
  if (
    privateMode ||
    !["macos", "windows"].includes(platform) ||
    ["checking", "downloading"].includes(releaseState)
  )
    return;
  if (auto && (!p.checkAtStartup || releaseState !== "idle")) return;

  releaseUserAction = !auto;
  const download = releaseState === "available";
  if (download) {
    if ([...transfers.values()].some((t) => t.status === "Downloading")) {
      notice("Finish your active downloads before updating.");
      return;
    }
    save();
  }
  releaseState = download ? "downloading" : "checking";
  refreshUpdate();
  send(download ? "downloadUpdate" : "checkUpdate");
}
function refreshUpdate() {
  panes.clear();
  const card = $("#softwareUpdate");
  if (card) card.outerHTML = releaseCard();
}
function about() {
  const rows = [
    ["Creator", "Rudy12"],
    ["Release version", version],
    ["Browser core", "Rust · Tao + Wry"],
    ["Interface", "TypeScript, JavaScript, HTML & CSS"],
    [
      "Platform",
      platform === "windows"
        ? "Windows"
        : platform === "macos"
          ? "macOS"
          : "Linux",
    ],
    [
      "Web engine",
      platform === "windows"
        ? "Microsoft Edge WebView2"
        : platform === "macos"
          ? "WebKit"
          : "WebKitGTK",
    ],
    ["Engine version", engineVersion || "Unavailable"],
    ["Profile", privateMode ? "Incognito · temporary" : identity.name],
    ["Themes", String(Object.keys(palettes).length)],
    ["Filter data", "AdAway · CC BY 3.0 · credits in README"],
    ["License information", "Simple Icons · CC0 brand marks"],
  ];
  return (
    '<div class="about">' +
    logoHTML +
    "<h2>Lantern</h2><p>Version " +
    esc(version) +
    " · Created by Rudy12</p></div>" +
    releaseCard() +
    rows
      .map(
        ([k, v]) =>
          '<div class="row"><span>' +
          esc(k) +
          "</span><strong>" +
          esc(v) +
          "</strong></div>",
      )
      .join("")
  );
}
const vertical = () => p.tabs === "Vertical";
const contentOffset = () => (side ? 232 : vertical() ? p.railWidth : 0);
function pinnedCount() {
  const first = tabs.findIndex((t) => !t.pinned);
  return first < 0 ? tabs.length : first;
}
function pinTab(t) {
  if (!tabs.includes(t)) return;
  tabs.splice(tabs.indexOf(t), 1);
  t.pinned = !t.pinned;
  tabs.splice(pinnedCount(), 0, t);
  dismiss();
  revealCurrent();
  if (p.restore) save();
}
function toggleLayout() {
  if (vertical()) p.tabs = db.lastStrip === "Compact" ? "Compact" : "Separate";
  else {
    db.lastStrip = p.tabs;
    p.tabs = "Vertical";
  }
  side = false;
  save();
  dismiss();
}
function railSummary() {
  document.documentElement.classList.toggle("protectPins", p.protectPins);
  const rail = $("#tabRail");
  rail.hidden = !vertical() || side;
  if (!vertical()) {
    $("#railFind").value = "";
    return;
  }
  rail.style.width = p.railWidth + "px";
  const sleeping = tabs.reduce((n, t) => n + Number(!!t.sleep), 0);
  $("#railSummary").textContent =
    tabs.length +
    (tabs.length === 1 ? " tab" : " tabs") +
    (sleeping ? " · " + sleeping + " asleep" : "");
  $("#railFind").hidden = !p.railSearch;
  applyRailFilter();
}
function applyRailFilter() {
  const q =
    vertical() && p.railSearch ? $("#railFind").value.trim().toLowerCase() : "";
  let shown = 0;
  for (const [t, node] of tabNodes) {
    node.hidden =
      !!q &&
      !(t.title + " " + (t.url || tr("Start Page"))).toLowerCase().includes(q);
    if (!node.hidden) shown++;
  }
  $("#railEmpty").hidden = !!shown;
}
$("#railFind").oninput = burst(applyRailFilter);
$("#railFind").onkeydown = (e) => {
  if (e.key === "Escape") {
    e.stopPropagation();
    e.target.value = "";
    applyRailFilter();
    e.target.blur();
  }
  if (e.key === "Enter" && !e.isComposing) {
    const t = tabs.find((t) => !tabNodes.get(t)?.hidden);
    if (t) {
      e.target.value = "";
      applyRailFilter();
      selectTab(t);
    }
  }
};
function moveTab(t, to) {
  const from = tabs.indexOf(t);
  if (from < 0 || from === to || !tabs[to] || !!t.pinned !== !!tabs[to].pinned)
    return;
  tabs.splice(from, 1);
  tabs.splice(to, 0, t);
  updateBar();
  revealCurrent();
  if (p.restore) save();
}
let dragged;
document.addEventListener("dragstart", (e) => {
  const slot = e.target.closest("[data-slot]");
  if (!slot) return;
  dragged = tabs.find((t) => t.id === +slot.dataset.slot);
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "Lantern tab");
  slot.classList.add("moving");
});
function clearDrag() {
  document
    .querySelectorAll(".tab.moving,.tab.dropTarget")
    .forEach((n) => n.classList.remove("moving", "dropTarget"));
  dragged = null;
}
document.addEventListener("dragend", clearDrag);
document.addEventListener("dragover", (e) => {
  if (!dragged) return;
  const slot = e.target.closest("[data-slot]");
  const t = tabs.find((t) => t.id === +slot?.dataset.slot);
  document.querySelector(".tab.dropTarget")?.classList.remove("dropTarget");
  if (!t || t === dragged || !!t.pinned !== !!dragged.pinned) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  slot.classList.add("dropTarget");
});
document.addEventListener("drop", (e) => {
  if (!dragged) return;
  e.preventDefault();
  const id = e.target.closest("[data-slot]")?.dataset.slot;
  moveTab(
    dragged,
    tabs.findIndex((t) => t.id === +id),
  );
  clearDrag();
});

function cleanup() {
  const protectedTab = (t) =>
    t.edited ||
    t.playing ||
    t === current ||
    t.pinned ||
    pair?.includes(t) ||
    !t.url ||
    domains(p.keepAwake).includes(host(t.url));
  const keep = new Set(tabs.filter(protectedTab).map((t) => t.url));
  const eligible = tabs
    .filter((t) => !protectedTab(t))
    .sort((a, b) => b.last - a.last);
  const snapshot = new Map(tabs.map((t) => [t, t.url]));
  const duplicates = new Set();
  for (const t of eligible) {
    if (keep.has(t.url)) duplicates.add(t);
    keep.add(t.url);
  }
  panel(
    "cleanup",
    '<div class="setHead"><h2>Review tabs</h2>' +
      btn("dismiss", "Cancel", "close") +
      '</div><p>Pinned, visible and always-awake tabs are excluded. Both actions discard page state, including forms and audio.</p><div class="reviewModes"><button data-scope="copies">Duplicates</button><button data-scope="awake">Loaded</button><button data-scope="all">All eligible</button></div><div id="reviewList"></div><div class="reviewFoot"><button id="reviewSelect">Select all</button><span id="reviewCount"></span><button id="reviewSleep">Unload</button><button id="reviewClose">Close tabs</button></div>',
  );
  let visible = [],
    chosen = new Map();
  function count() {
    $("#reviewCount").textContent = chosen.size + " selected";
    $("#reviewSelect").textContent =
      chosen.size && chosen.size === visible.length
        ? "Deselect all"
        : "Select all";
    $("#reviewSelect").disabled = !visible.length;
    $("#reviewSleep").disabled = ![...chosen.keys()].some((t) => !t.sleep);
    $("#reviewClose").disabled = !chosen.size;
  }
  function fill(scope) {
    chosen.clear();
    document
      .querySelectorAll("[data-scope]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.scope === scope),
      );
    visible = eligible.filter((t) =>
      scope === "copies"
        ? duplicates.has(t)
        : scope === "awake"
          ? !t.sleep
          : true,
    );
    $("#reviewList").innerHTML =
      visible
        .map(
          (t) =>
            '<label title="' +
            esc(t.url) +
            '"><input type="checkbox" value="' +
            t.id +
            '">' +
            logo({ url: t.url }, true) +
            '<span class="clip">' +
            esc(t.title || host(t.url)) +
            '<small class="clip">' +
            esc(t.url) +
            "</small></span>" +
            (t.sleep ? icon("dark") : "") +
            "</label>",
        )
        .join("") || "<p>No matching tabs.</p>";
    $("#reviewList").scrollTop = 0;
    count();
  }
  document
    .querySelectorAll("[data-scope]")
    .forEach((b) => (b.onclick = () => fill(b.dataset.scope)));
  $("#reviewList").onchange = (e) => {
    const t = visible.find((t) => t.id === +e.target.value);
    if (!t) return;
    if (e.target.checked) chosen.set(t, t.url);
    else chosen.delete(t);
    count();
  };
  $("#reviewSelect").onclick = () => {
    const select = chosen.size !== visible.length;
    chosen.clear();
    document.querySelectorAll("#reviewList input").forEach((el, i) => {
      el.checked = select;
      if (select) chosen.set(visible[i], visible[i].url);
    });
    count();
  };
  function commit(close) {
    // A background navigation can invalidate either a copy or its keeper.
    if (
      tabs.length !== snapshot.size ||
      tabs.some((t) => snapshot.get(t) !== t.url)
    ) {
      cleanup();
      return notice("A tab changed. Review the list again.");
    }
    const items = [...chosen]
      .filter(
        ([t, url]) => tabs.includes(t) && t.url === url && !protectedTab(t),
      )
      .map(([t]) => t);
    if (items.length !== chosen.size) {
      cleanup();
      return notice("A tab changed. Review the list again.");
    }
    const remove = new Set(items);
    for (const t of items) {
      if (!t.sleep) send("drop", t.id);
      if (close) rememberClosed(t);
      else t.sleep = true;
    }
    if (close) tabs = tabs.filter((t) => !remove.has(t));
    dismiss();
    if (p.restore) save();
  }
  $("#reviewSleep").onclick = () => commit(false);
  $("#reviewClose").onclick = () => commit(true);
  fill(duplicates.size ? "copies" : "awake");
}
let librarySection = "bookmarks",
  libraryQuery = "";
function library() {
  const lib = $("aside");
  lib.id = "libraryPanel";
  lib.innerHTML =
    '<div class="setHead"><h3>' +
    tr("Library") +
    "</h3>" +
    btn("settings", "Settings", "settings") +
    btn("sidebar", "Close Library", "close") +
    '</div><input id="libSearch" type="search" placeholder="Search library" aria-label="Search library"><div id="libNav"></div><div id="libResults"></div>';
  const find = $("#libSearch");
  find.placeholder = tr("Search library");
  find.setAttribute("aria-label", find.placeholder);
  find.value = libraryQuery;
  if (current.url) {
    const saveButton = document.createElement("button");
    saveButton.className = "librarySave";
    saveButton.dataset.act = "saveFavorite";
    saveButton.innerHTML =
      icon("bookmark") +
      esc(
        tr(
          db.bookmarks.some((b) => b.url === current.url)
            ? "Remove favorite"
            : "Add favorite",
        ),
      );
    find.before(saveButton);
  }
  for (const [key, label, mark] of [
    ["bookmarks", "Favorites", "bookmark"],
    ["reading", "Reading list", "note"],
    ["history", "History", "history"],
  ]) {
    const b = document.createElement("button");
    b.innerHTML = icon(mark) + tr(label);
    b.dataset.section = key;
    b.onclick = () => {
      librarySection = key;
      libraryItems();
    };
    $("#libNav").append(b);
  }
  find.oninput = burst(() => {
    if (!find.isConnected) return;
    libraryQuery = find.value;
    libraryItems();
  });
  find.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      find.oninput.flush();
      $("#libResults [data-list]")?.click();
    }
  };
  libraryItems();
}
function libraryRow(k, b, i) {
  return (
    '<div class="libRow"><button data-list="' +
    k +
    '" data-index="' +
    i +
    '" title="' +
    esc(b.url) +
    '">' +
    logo(b, true) +
    '<span class="clip">' +
    esc(b.title || host(b.url)) +
    '<small class="clip">' +
    esc(host(b.url)) +
    '</small></span></button><button data-lib-remove="' +
    i +
    '" aria-label="Remove entry" title="Remove entry">' +
    icon("close") +
    "</button></div>"
  );
}
function libraryItems(preserve = false) {
  const results = $("#libResults");
  if (!side || !results) return;
  const before = preserve === true ? results.scrollTop : 0;
  const k = librarySection,
    terms = libraryQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = [];
  for (const [i, b] of db[k].entries()) {
    if (terms.length) {
      const label = ((b.title || "") + " " + b.url).toLowerCase();
      if (!terms.every((word) => label.includes(word))) continue;
    }
    items.push([i, b]);
  }
  const hits = items.length;
  document
    .querySelectorAll("#libNav button")
    .forEach((b) => b.classList.toggle("selected", b.dataset.section === k));
  results.onscroll = null;
  libraryObserver?.disconnect();
  results.innerHTML =
    '<div class="setHead"><small>' +
    hits +
    (hits === 1 ? " result" : " results") +
    "</small>" +
    (k === "bookmarks"
      ? btn("addFavorite", "Add favorite", "new")
      : k === "reading" && current.url
        ? btn("readLater", "Save for later", "new")
        : "") +
    "</div>" +
    (hits
      ? '<div class="libWindow"></div>'
      : "<p>" + tr("No matches here.") + "</p>");
  if (!hits) return;
  const container = results.lastElementChild,
    height = 52,
    pad = 5;
  container.style.height = height * hits + "px";
  results.scrollTop = before;
  let previous = "";
  const render = () => {
    if (!container.isConnected || !side) return;
    const pos = Math.max(0, results.scrollTop - 30);
    const first = Math.max(0, Math.floor(pos / height) - pad);
    const last = Math.min(
      hits,
      Math.ceil((pos + results.clientHeight) / height) + pad,
    );
    const key = first + "/" + last;
    if (key === previous) return;
    previous = key;
    const live = new Map(
      Array.from(container.children, (n) => [Number(n.dataset.index), n]),
    );
    for (const [i, node] of live) if (i < first || i >= last) node.remove();
    let anchor = container.firstElementChild;
    for (let i = first; i < last; i++) {
      let node = live.get(i);
      if (!node) {
        const [original, b] = items[i];
        const t = document.createElement("template");
        t.innerHTML = libraryRow(k, b, original);
        node = t.content.firstElementChild;
        node.dataset.index = i;
        node.style.transform = "translateY(" + i * height + "px)";
        node.setAttribute("aria-posinset", i + 1);
        node.setAttribute("aria-setsize", hits);
        container.insertBefore(node, anchor);
      }
      anchor = node.nextElementSibling;
    }
  };
  render();
  results.onscroll = frameBatch(render);
  if (typeof ResizeObserver !== "undefined") {
    libraryObserver = new ResizeObserver(results.onscroll);
    libraryObserver.observe(results);
  }
}
let libraryObserver;
function wake(t) {
  if (t.sleep && t.url) {
    t.sleep = false;
    send("open", t.id, t.url);
  }
}
function cleanAddress(value) {
  const valid = safeUrl(value);
  if (!valid || !p.stripTracking) return valid;
  const u = new URL(valid);
  for (const k of [...u.searchParams.keys()])
    if (/^(utm_.*|gclid|fbclid|msclkid)$/i.test(k)) u.searchParams.delete(k);
  return u.href;
}
function makeTab(url = "", sleep = false) {
  return {
    id: ++serial,
    url: cleanAddress(url),
    title: "",
    count: 0,
    last: Date.now(),
    sleep: !!sleep && !!url,
  };
}
function add(url = "", sleep = false) {
  if (current) current.last = Date.now();
  current = makeTab(url, sleep);
  tabs.push(current);
  if (current.url && !current.sleep) send("open", current.id, current.url);
  return current;
}
// Only user-opened links are eligible. No requests for hover, typed text or history.
let warmTimer;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    releasePrime();
    clearTimeout(warmTimer);
    warmTimer = 0;
  } else if (current && p) prepareBackground();
});
function prepareBackground() {
  if (
    warmTimer ||
    privateMode ||
    document.hidden ||
    !p.deferBackground ||
    !p.warmLimit
  )
    return;
  const loaded = tabs.reduce((n, t) => n + Number(!!t.url && !t.sleep), 0);
  if (
    (p.tabBudget && loaded >= p.tabBudget) ||
    tabs.filter((t) => t.warmed && t !== current && !t.sleep).length >=
      p.warmLimit
  )
    return;
  const target = tabs.find((t) => t.queued && t.sleep && t !== current);
  if (!target) return;
  warmTimer = setTimeout(() => {
    warmTimer = 0;
    if (document.hidden || !p.deferBackground || !p.warmLimit || privateMode)
      return;
    if (
      tabs.includes(target) &&
      target.sleep &&
      target.queued &&
      target !== current
    ) {
      if (
        p.tabBudget &&
        tabs.filter((t) => t.url && !t.sleep).length >= p.tabBudget
      )
        return;
      if (
        tabs.filter((t) => t.warmed && t !== current && !t.sleep).length >=
        p.warmLimit
      )
        return;
      target.queued = false;
      target.sleep = false;
      target.warmed = true;
      target.last = Date.now();
      send("open", target.id, target.url, true);
      const node = tabNodes.get(target);
      if (node) {
        node.asleep = false;
        node.querySelector(".clip").textContent =
          target.title || host(target.url);
      }
      railSummary();
      updateActivity();
    }
    prepareBackground();
  }, 320);
}
function openLink(url, front = false) {
  const u = safeUrl(url);
  if (!u) return;
  const t = makeTab(u, !front && p.deferBackground);
  t.opener = current.id;
  t.queued = t.sleep && !privateMode && p.warmLimit > 0;
  let index = p.adjacent ? tabs.indexOf(current) + 1 : tabs.length;
  while (index < tabs.length && tabs[index].opener === current.id) index++;
  index = Math.max(pinnedCount(), index);
  tabs.splice(index, 0, t);
  if (!t.sleep) send("open", t.id, t.url, !front);
  if (front) selectTab(t);
  else {
    const target = tabNodes.get(current)?.parentElement;
    if (
      target &&
      tabNodes.size === tabs.length - 1 &&
      !vertical() &&
      tabSignature === [p.tabs, p.tabIcons, p.iconMode].join("/")
    ) {
      const next =
        tabNodes.get(tabs[index + 1]) ||
        target.querySelector('[data-act="new"]');
      target.insertBefore(createTabNode(t), next || null);
      document.documentElement.classList.remove("onlyTab");
    } else updateBar();
    if (p.restore) save();
    if (!current.url) updateActivity();
    if (t.queued) prepareBackground();
  }
}
function updateActivity() {
  const stat = $("#tabCounts");
  if (stat) stat.textContent = tabs.filter((t) => t.url && !t.sleep).length;
  const sleeping = $("#sleepCounts");
  if (sleeping) sleeping.textContent = tabs.filter((t) => t.sleep).length;
}
function selectTab(t) {
  completion.close();
  if (!t) return;
  if (preparedTab && preparedTab !== t) releasePrime();
  if (t.queued || t.warmed) {
    t.queued = t.warmed = false;
    prepareBackground();
  }
  if (vertical() && $("#railFind").value) {
    $("#railFind").value = "";
    applyRailFilter();
  }
  if (
    current !== t &&
    t.url &&
    current.url &&
    !pair &&
    !side &&
    !busy() &&
    tabNodes.has(t) &&
    tabNodes.has(current) &&
    !t.sleep
  ) {
    current.last = Date.now();
    tabNodes.get(current).classList.remove("current");
    current = t;
    const node = tabNodes.get(t);
    node.classList.add("current");
    field.blur();
    refreshAddress();
    revealCurrent();
    layout(true);
    if (p.restore) commitSelection();
    return;
  }
  if (current !== t) current.last = Date.now();
  current = t;
  wake(t);
  field.blur();
  dismiss();
  if (p.restore) save();
}
function closeTab(t) {
  if (!t) return;
  const i = tabs.indexOf(t);
  if (i < 0) return;
  if (t.pinned && p.protectPins) {
    dismiss();
    notice("Unpin this tab before closing it.");
    return;
  }
  rememberClosed(t);
  removeTab(t, i);
}
function rememberClosed(t) {
  if (t.url && rememberUrl(t.url)) {
    recentlyClosed.unshift({ url: t.url, title: t.title });
    recentlyClosed.length = Math.min(p.closedLimit, recentlyClosed.length);
  }
}
function removeTab(t, i) {
  if (preparedTab === t) {
    // The regular close path below already sends a drop.
    preparedTab = null;
    releasePrime();
  }
  if (pair?.includes(t)) pair = null;
  tabs.splice(i, 1);
  if (t === current) {
    const next =
      p.afterClose === "Previous"
        ? tabs[i - 1] || tabs[0]
        : p.afterClose === "Most recent"
          ? tabs.slice().sort((a, b) => b.last - a.last)[0]
          : tabs[Math.min(i, tabs.length - 1)];
    current = next || add();
  }
  send("drop", t.id);
  selectTab(current);
  prepareBackground();
}
function tabKey(k) {
  if (k === "tab" || k === "Shift+tab") {
    selectTab(
      tabs[
        (tabs.indexOf(current) + (k === "tab" ? 1 : -1) + tabs.length) %
          tabs.length
      ],
    );
    return true;
  }
  if (/^[1-9]$/.test(k)) {
    selectTab(k === "9" ? tabs.at(-1) : tabs[+k - 1]);
    return true;
  }
  if (k === "Shift+t" && !Object.values(p.keys).includes(k)) {
    act("reopen");
    return true;
  }
  return false;
}
function overview() {
  if (popup === "overview") return dismiss(true);
  retirePanel();
  popup = "overview";
  const box = $("#pop");
  $("#backdrop").hidden = livePanel();
  box.hidden = false;
  box.classList.remove("quick", "editor");
  box.removeAttribute("style");
  const anchor = $("#bar [data-act=overview]").getBoundingClientRect();
  box.style.top =
    (anchor.bottom || $("#bar").getBoundingClientRect().bottom) + 6 + "px";
  box.style.left = "auto";
  box.style.right =
    Math.max(
      12,
      Math.min(innerWidth - box.offsetWidth - 12, innerWidth - anchor.right),
    ) + "px";
  box.innerHTML =
    '<div class="spread"><h3>' +
    tabs.length +
    " open " +
    (tabs.length === 1 ? "tab" : "tabs") +
    "</h3>" +
    btn("new", "New tab", "new") +
    '</div><input id="findTab" type="search" placeholder="Search tabs"><div id="results"></div>';
  const find = $("#findTab");
  $("#results").innerHTML =
    tabs
      .map(
        (t) =>
          '<button class="' +
          (current === t ? "selected" : "") +
          '" data-tab="' +
          t.id +
          '" data-match="' +
          esc(
            [t.title, t.url, !t.url ? "Start Page" : ""]
              .join(" ")
              .toLowerCase(),
          ) +
          '">' +
          (t.url ? logo({ url: t.url }, true) : icon("home")) +
          '<span class="clip">' +
          esc(t.title || host(t.url) || tr("Start Page")) +
          "</span>" +
          (t.sleep ? " ◌" : "") +
          "</button>",
      )
      .join("") + "<p hidden>No matching tabs</p>";
  layout();
  bindTabSearch(find);
}
let menuTab;
function tabMenu(t, e) {
  menuTab = t;
  popup = "tab";
  const el = $("#pop");
  el.hidden = false;
  $("#backdrop").hidden = livePanel();
  el.innerHTML =
    action("new", "New Tab", "new") +
    (t !== current && t.url && current.url
      ? action("join", "Split with current tab", "split")
      : "") +
    action("pinTarget", t.pinned ? "Unpin tab" : "Pin tab", "pin") +
    keepSiteAction(t) +
    action("duplicate", "Duplicate Tab", "sidebar") +
    action("moveLeft", vertical() ? "Move up" : "Move Left", "back") +
    action("moveRight", vertical() ? "Move down" : "Move Right", "forward") +
    (t !== current && !t.pinned && !pair?.includes(t) && t.url && !t.sleep
      ? action("unload", "Unload Tab", "dark")
      : "") +
    action("cleanup", "Review tabs", "review") +
    (t.pinned && p.protectPins
      ? ""
      : action("closeTarget", "Close Tab", "close")) +
    (recentlyClosed.length
      ? action("reopen", "Reopen Closed Tab", "history")
      : "");
  el.style.left = Math.max(8, Math.min(innerWidth - 325, e.clientX)) + "px";
  el.style.top =
    Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, e.clientY)) + "px";
  layout();
}
function reorder(t, offset) {
  moveTab(t, tabs.indexOf(t) + offset);
  dismiss();
}
function targetLink(el) {
  const l = el.closest("[data-url],[data-list]");
  if (!l || el.closest("[data-remove]")) return "";
  return l.dataset.url || db[l.dataset.list]?.[+l.dataset.index]?.url || "";
}
document.addEventListener("contextmenu", (e) => {
  const tab = e.target.closest("[data-slot]"),
    fav = e.target.closest("[data-fav]");
  if (tab && !busy()) {
    e.preventDefault();
    tabMenu(
      tabs.find((t) => t.id === +tab.dataset.slot),
      e,
    );
  } else if (fav) {
    e.preventDefault();
    showFavoriteForm(+fav.dataset.fav);
  }
});
document.addEventListener("mousedown", (e) => {
  if (e.button === 1 && (targetLink(e.target) || e.target.closest(".tab")))
    e.preventDefault();
});
document.addEventListener("auxclick", (e) => {
  if (e.button !== 1) return;
  const el = e.target.closest(".tab"),
    url = targetLink(e.target);
  if (el && p.middleClose) {
    e.preventDefault();
    closeTab(tabs.find((t) => t.id === +el.dataset.slot));
  } else if (url) {
    e.preventDefault();
    openLink(url, e.shiftKey ? !p.foreground : p.foreground);
  } else if (e.target.closest("#tabs,#compact,#stack")) act("new");
});

// Do not transmit keystrokes or guess a destination. Only prepare an empty
// engine while the first query is being typed. Pasting and submitting skips it.
let primeTimer, expiryTimer, preparedTab;
function releasePrime() {
  clearTimeout(primeTimer);
  clearTimeout(expiryTimer);
  if (preparedTab && !preparedTab.url && tabsById.has(preparedTab.id))
    send("drop", preparedTab.id);
  preparedTab = null;
}
function prepareFirstSearch(input) {
  if (
    privateMode ||
    !p.warmLimit ||
    p.newSearch ||
    current.url ||
    (p.tabBudget && p.tabBudget <= 4)
  )
    return;
  if (!input.value.trim()) return releasePrime();
  if (preparedTab === current) return;
  releasePrime();
  const tab = current;
  primeTimer = setTimeout(() => {
    if (
      tab !== current ||
      tab.url ||
      !input.isConnected ||
      document.hidden ||
      !input.value.trim() ||
      busy() ||
      tabs.some((t) => t.url && !t.sleep)
    )
      return;
    preparedTab = tab;
    send("prepare", tab.id);
    expiryTimer = setTimeout(releasePrime, 15000);
  }, 80);
}
function go(u, newTab = false) {
  u = cleanAddress(u);
  if (!u) return notice("Enter a valid website");
  if (
    p.httpsOnly &&
    u.startsWith("http:") &&
    !["localhost", "127.0.0.1", "[::1]"].includes(host(u))
  )
    u = "https:" + u.slice(5);
  if (newTab) add(u);
  else {
    const reuse =
      current.url && !pair && !side && !busy() && !current.sleep && !vertical();
    delete current.web;
    delete current.localTerm;
    delete current.localScope;
    current.url = u;
    current.title = "";
    current.sleep = false;
    releasePrime();
    send("open", current.id, u);
    if (reuse) {
      field.blur();
      updateBar();
      layout(true);
      if (p.restore) save();
      return;
    }
  }
  selectTab(current);
}
function retirePanel() {
  completion.close();
  floating.hide($("#pop"));
  if (popup === "overview") $("#pop").removeAttribute("style");
  if (popup === "transfers") {
    floating.animate($("#pop"), true);
    $("#pop").removeAttribute("style");
  }
}
function dismiss(unchanged = false) {
  retirePanel();
  const menuOpen = popup === "menu";
  const simpleClose = livePanel() && current?.url;
  panes.clear();
  if ($("#pop").firstChild) $("#pop").replaceChildren();
  $("#pop").classList.remove("editor", "quick");
  binding = "";
  popup = "";
  if (!$("#settings").hidden) $("#rows").replaceChildren();
  $("#pop").hidden = $("#settings").hidden = $("#backdrop").hidden = true;
  if (unchanged === true && (menuOpen || simpleClose)) layout(true);
  else draw(menuOpen);
}
function toggle(k, title, checked = p[k]) {
  return (
    '<label class="row">' +
    esc(tr(title)) +
    '<input type="checkbox" data-pref="' +
    k +
    '" ' +
    (checked ? "checked" : "") +
    "></label>"
  );
}
function gallery() {
  return (
    '<div class="wallpapers">' +
    Object.entries(walls)
      .filter(
        ([name, id]) => !id || !p.noRemoteArt || Object.hasOwn(staticArt, name),
      )
      .map(
        ([name, id]) =>
          '<button data-wall="' +
          name +
          '" class="' +
          (effectiveWall() === name ? "selected" : "") +
          '" style="background:' +
          esc(
            staticArt[name] ||
              (id
                ? "url(" + photoUrl(id, 380) + ") center/cover"
                : "linear-gradient(130deg,#86c2e8,#c8abd9)"),
          ) +
          '">' +
          name +
          "</button>",
      )
      .join("") +
    "</div>" +
    action("upload", "Choose a local image…", "gallery") +
    (db.image || hasLocal ? action("local", "Use saved image", "home") : "")
  );
}
function pop(k, point) {
  if (popup === k) return dismiss(true);
  retirePanel();
  $("#pop").classList.remove("quick", "editor");
  const el = $("#pop"),
    h = here();
  popup = k;
  el.hidden = false;
  $("#backdrop").hidden = livePanel();
  const option = (v, t) =>
    '<option value="' +
    v +
    '" ' +
    ((domains(p.off).includes(h)
      ? "off"
      : domains(p.on).includes(h)
        ? "on"
        : "auto") === v
      ? "selected"
      : "") +
    ">" +
    t +
    "</option>";
  el.innerHTML = {
    transfers: transferPanel,
    menu: () =>
      action("new", "New Tab", "new") +
      action("privateWindow", "New incognito window", "lock") +
      (!privateMode && !siteApp
        ? action(
            "profiles",
            tr("Profiles & Apps") + " · " + identity.name,
            "profiles",
          ) +
          (appAddress()
            ? action("installApp", "Install site as app…", "installApp")
            : "")
        : "") +
      (siteApp ? action("appHome", "Return to " + siteApp.name, "home") : "") +
      (recentlyClosed.length
        ? action("reopen", "Reopen Closed Tab", "history")
        : "") +
      (current.url
        ? action("start", "Start Page", "home") +
          action("readLater", "Save for Later", "bookmark")
        : "") +
      (tabs.length > 1
        ? action("overview", "Search open tabs", "overview")
        : "") +
      action("sidebar", "Bookmarks and History", "sidebar") +
      action("transfers", "Downloads", "transfers") +
      (tabs.length > 1 || current.url
        ? action("close", "Close Tab", "close")
        : ""),
    gallery: () =>
      "<h3>Customize Start Page</h3>" +
      layoutPicker() +
      action("widgets", "Arrange widgets", "layout") +
      action("studio", "Layout & wallpaper rotation", "gallery") +
      toggle("favorites", "Favorites") +
      toggle("frequent", "Frequently Visited") +
      toggle("report", "Privacy Report") +
      toggle("clock", "Clock") +
      toggle("reading", "Reading List") +
      toggle("notes", "Quick Note") +
      action("customize", "All Home settings", "settings") +
      gallery(),
    dark: () =>
      "<h3>Website appearance</h3>" +
      toggle("dark", "Force dark mode globally") +
      (h
        ? '<label class="row"><span class="clip">' +
          esc(h) +
          '</span><select id="siteDark">' +
          option("auto", "Use global") +
          option("on", "On") +
          option("off", "Off") +
          "</select></label>"
        : "") +
      action("reading", "Reading settings…", "dark"),
    shield: () =>
      "<h3>Privacy Report</h3>" +
      shieldSummary() +
      "<p><strong data-count>" +
      current.count +
      "</strong> blocked in this tab</p>" +
      stats() +
      (h
        ? toggle("pause", "Allow ads on " + h, domains(p.allow).includes(h))
        : "") +
      (p.shieldDetails
        ? '<div id="hostLog">' + blockedHosts() + "</div>"
        : "") +
      (h ? action("reload", "Reload this page", "reload") : "") +
      action("lab", "Filter Lab", "search") +
      action("privacy", "Privacy settings…", "shield"),
    context: () =>
      action("translate", "Translate page with Google", "translate") +
      action("reload", "Reload", "reload") +
      action("saveFavorite", "Toggle favorite", "bookmark") +
      "<p>Shift + right-click for system menu</p>",
    prompt: () =>
      "<h3>Translate this page?</h3><p>Google Translate will receive the full page address.</p>" +
      action(
        "translate",
        "Translate to " + languages[p.language],
        "translate",
      ) +
      action("dismiss", "Not now"),
  }[k]();
  if (k === "transfers") {
    renderTransfers();
    floating.animate(el);
    layout();
    return;
  }
  const box = $('[data-act="' + k + '"]')?.getBoundingClientRect();
  const width = el.offsetWidth,
    height = el.offsetHeight;
  el.style.left =
    Math.max(
      12,
      Math.min(
        innerWidth - width - 14,
        point?.[0] ?? (box?.right || innerWidth) - width,
      ),
    ) + "px";
  el.style.top =
    Math.max(
      12,
      Math.min(
        innerHeight - height - 16,
        point?.[1] ??
          (k === "gallery"
            ? innerHeight - height - 66
            : (box?.bottom || $("#bar").getBoundingClientRect().bottom) + 6),
      ),
    ) + "px";
  layout();
}
function stats() {
  return (
    "<p><b data-today>" +
    today() +
    "</b> today · <b data-total>" +
    db.total +
    "</b> all time</p>"
  );
}
const languages = {
  en: "English",
  pl: "Polish",
  es: "Spanish",
  de: "German",
  fr: "French",
  ja: "Japanese",
  it: "Italian",
  pt: "Portuguese",
  uk: "Ukrainian",
  ko: "Korean",
  ar: "Arabic",
  "zh-CN": "Chinese",
  "zh-TW": "Chinese (Traditional)",
  nl: "Dutch",
  tr: "Turkish",
  ru: "Russian",
  sv: "Swedish",
  id: "Indonesian",
  cs: "Czech",
  sk: "Slovak",
  ro: "Romanian",
  fi: "Finnish",
  da: "Danish",
  no: "Norwegian",
  hi: "Hindi",
  he: "Hebrew",
  el: "Greek",
  vi: "Vietnamese",
  th: "Thai",
  hu: "Hungarian",
  bg: "Bulgarian",
  et: "Estonian",
  lt: "Lithuanian",
  lv: "Latvian",
  hr: "Croatian",
  sr: "Serbian",
  sl: "Slovenian",
  ca: "Catalan",
  bn: "Bengali",
  ms: "Malay",
  fa: "Persian",
  sw: "Swahili",
  ta: "Tamil",
  ur: "Urdu",
  fil: "Filipino",
  is: "Icelandic",
  ga: "Irish",
  cy: "Welsh",
  af: "Afrikaans",
  sq: "Albanian",
  hy: "Armenian",
  ka: "Georgian",
  az: "Azerbaijani",
  eu: "Basque",
  gl: "Galician",
  mr: "Marathi",
  te: "Telugu",
  ne: "Nepali",
  gu: "Gujarati",
  ml: "Malayalam",
  kn: "Kannada",
  pa: "Punjabi",
  zu: "Zulu",
  am: "Amharic",
  mk: "Macedonian",
  bs: "Bosnian",
  mt: "Maltese",
  km: "Khmer",
  lo: "Lao",
  mn: "Mongolian",
  kk: "Kazakh",
  uz: "Uzbek",
  si: "Sinhala",
  my: "Burmese",
  be: "Belarusian",
  eo: "Esperanto",
  ha: "Hausa",
  ig: "Igbo",
  yo: "Yoruba",
  so: "Somali",
  ps: "Pashto",
  ht: "Haitian Creole",
  la: "Latin",
  lb: "Luxembourgish",
  mg: "Malagasy",
  mi: "Maori",
  gd: "Scots Gaelic",
  tg: "Tajik",
  ky: "Kyrgyz",
  ny: "Chichewa",
  sn: "Shona",
  su: "Sundanese",
  xh: "Xhosa",
  yi: "Yiddish",
  sd: "Sindhi",
  ku: "Kurdish",
  co: "Corsican",
  fy: "Frisian",
  haw: "Hawaiian",
  sm: "Samoan",
  st: "Sesotho",
  sa: "Sanskrit",
  tt: "Tatar",
  tk: "Turkmen",
  rw: "Kinyarwanda",
  ug: "Uyghur",
  ceb: "Cebuano",
  as: "Assamese",
  or: "Odia",
  om: "Oromo",
  ti: "Tigrinya",
  qu: "Quechua",
  ay: "Aymara",
  gn: "Guarani",
  jv: "Javanese",
};
let identity = { id: "default", name: "Default" },
  siteApp = null,
  libraryBusy = false;
let shelf = { profiles: [], apps: [], canCreate: true, message: "" };
function appAddress() {
  try {
    const u = new URL(current.url);
    if (u.protocol !== "https:" || u.username || u.password) return "";
    u.hash = "";
    u.search = "";
    return u.href;
  } catch {
    return "";
  }
}
function libraryCommand(cmd, param = "") {
  if (privateMode || siteApp || libraryBusy) return;
  libraryBusy = true;
  const panel = $("#identityPanel");
  if (panel) panel.inert = true;
  send("libraryCommand", cmd, param, appAddress(), current.id);
}
function profilePanel() {
  const url = appAddress();
  const button = (cmd, id, text) =>
    '<button data-identity="' +
    cmd +
    '" data-key-id="' +
    esc(id) +
    '">' +
    esc(tr(text)) +
    "</button>";
  const list = shelf.profiles
    .map((x) => {
      const active = x.id === identity.id;
      return (
        '<div class="identityLine"><span class="profileIcon">' +
        esc(Array.from(x.name)[0]?.toUpperCase()) +
        "</span><strong>" +
        esc(x.name) +
        "</strong>" +
        (active
          ? "<small>" + esc(tr("Current")) + "</small>"
          : button("switch", x.id, "Open")) +
        "</div>"
      );
    })
    .join("");
  const apps = shelf.apps
    .map(
      (x) =>
        '<div class="identityLine"><span class="profileIcon">' +
        icon("home") +
        "</span><div><strong>" +
        esc(x.name) +
        "</strong><small>" +
        esc(x.url) +
        "</small></div>" +
        button("launch", x.id, "Open") +
        button("remove", x.id, "Remove") +
        "</div>",
    )
    .join("");
  const installed = shelf.apps.some((x) => x.url === url);
  const title = url ? new URL(url).hostname.replace(/^www\./, "") : "";
  return (
    '<section id="identityPanel" ' +
    (libraryBusy ? "inert" : "") +
    '><p role="status">' +
    esc(shelf.message) +
    "</p><h3>" +
    esc(tr("Browser profiles")) +
    "</h3><p>Each profile has its own sign-ins, bookmarks, settings and history. Open profiles in separate windows.</p>" +
    list +
    (shelf.canCreate
      ? '<div class="identityLine"><input id="profileLabel" aria-label="Profile name" maxlength="42" placeholder="Profile name">' +
        button("create", "", "Create profile") +
        (identity.id === "default"
          ? ""
          : button("rename", "", "Rename current")) +
        "</div>"
      : "<p>Additional profiles require macOS 14 or newer.</p>") +
    "<h3>" +
    esc(tr("Site apps")) +
    " · " +
    esc(identity.name) +
    "</h3><p>Apps share this profile’s website logins. Browser settings and tab changes in app windows are temporary. Removing a launcher keeps website data.</p>" +
    (url && !installed
      ? '<div class="appOffer"><small>' +
        esc(url) +
        '</small><div class="identityLine"><input id="appName" aria-label="Site app name" maxlength="42" value="' +
        esc(title.slice(0, 42)) +
        '">' +
        button("install", "", "Install app") +
        "</div></div>"
      : url
        ? ""
        : "<p>Open an HTTPS page to install it as an app.</p>") +
    (apps || "<p>No site apps installed yet.</p>") +
    "</section>"
  );
}
function identityAction(button) {
  const cmd = button.dataset.identity;
  if (cmd === "remove" && button.textContent !== "Confirm") {
    button.textContent = "Confirm";
    setTimeout(() => (button.textContent = "Remove"), 4000);
    return;
  }
  const input =
    cmd === "install"
      ? $("#appName")
      : ["create", "rename"].includes(cmd)
        ? $("#profileLabel")
        : null;
  if (input && !input.value.trim()) {
    input.focus();
    return;
  }
  libraryCommand(cmd, input ? input.value.trim() : button.dataset.keyId);
}

const categories = [
  ["General", "settings", "#828895"],
  ["Wallpaper", "gallery", "#288ef8"],
  ["Privacy & Adblock", "shield", "#3487e6"],
  ["Website Dark Mode", "dark", "#6555cc"],
  ["Translation", "translate", "#3ba77c"],
  ["Advanced & Keys", "keyboard", "#757b88"],
  ["Start Page", "home", "#b57a32"],
  ["Performance", "sidebar", "#378673"],
  ["About Lantern", "info", "#77777b"],
  ["Tabs", "sidebar", "#879"],
  ["Icons & Toolbar", "gallery", "#587"],
  ["Search", "search", "#589"],
  ["Reading", "type", "#957"],
  ["Themes", "gallery", "#845da3"],
  ["Typography", "type", "#ab7852"],
  ["Home Layout", "layout", "#519185"],
  ["Security", "lock", "#527aba"],
  ["Site Permissions", "shield", "#6954ab"],
  ["Widgets", "layout", "#567ec4"],
  ["Filter Lab", "shield", "#5ba584"],
  ["Display & Glass", "gallery", "#347df6"],
  ["Profiles & Apps", "profiles", "#5979bb"],
];
const groups = [
  [
    [
      "uiLanguage",
      "Browser language",
      "locale",
      "Menus, toolbar and settings. Some text stays in English.",
    ],
    [
      "home",
      "Homepage",
      "text",
      "Leave blank for the Start Page. Enter a full URL.",
    ],
    ["restore", "Restore previous session"],
    [
      "downloads",
      "Download directory",
      "text",
      "Absolute path to an existing folder. Blank uses Downloads.",
    ],
    [
      "macFullscreen",
      "Use native full screen for the green button",
      "mac",
      "By default, Zoom keeps the menu bar and Dock available. Native full screen uses a separate space.",
    ],
  ],
  [
    ["wall", "Background", "gallery"],
    [
      "rotateArt",
      "Offline wallpaper rotation",
      ["Fixed", "Daily", "Hourly"],
      "Picking a wallpaper manually stops rotation.",
    ],
    ["dim", "Photo dimming", [0, 95]],
    ["skyStyle", "Background finish", ["Halo", "Flat", "Dusk", "Original"]],
    ["noRemoteArt", "Disable online wallpaper requests"],
  ],
  [
    ["block", "Block ads and trackers"],
    [
      "strict",
      "Tracking protection",
      "strict",
      "Strict also blocks some telemetry and tag managers.",
    ],
    ["cosmetic", "Hide ad containers"],
    [
      "fingerprint",
      "Fingerprint protection",
      ["Off", "Balanced", "Strict"],
      "Applies to new tabs. Balanced limits hardware, battery and GPU details. Strict also blocks canvas exports, pixel reads and offline audio rendering. Some editors, maps and games may break.",
    ],
    [
      "allow",
      "Allowed hosts",
      "area",
      "Exact hosts, one per line. Automatic pop-ups stay blocked.",
    ],
    [
      "shieldDetails",
      "Show recent blocked hosts in the shield",
      null,
      "Up to eight entries per tab, held in memory only.",
    ],
    ["stats", "Privacy report", "stats"],
    [
      "remember",
      "Record new visits",
      "bool",
      "Disable to stop adding history and recently closed tabs. Session restore is separate.",
    ],
    ["historyLimit", "Maximum saved visits", [10, 1000]],
    [
      "historySkip",
      "Exclude hosts from new history and recently closed tabs",
      "area",
      "Exact hostnames separated by spaces. Session restore and saved sets are separate.",
    ],
    [
      "omitQuery",
      "Remove queries and fragments from new history entries",
      null,
      "Some saved addresses may reopen differently.",
    ],
    [
      "stripTracking",
      "Remove common tracking parameters",
      "bool",
      "Removes utm_*, gclid, fbclid and msclkid on links opened by Lantern. Some signed links can break.",
    ],
    [
      "selective",
      "Clear selected data, history, block counts, notes, tasks, countdown and focus sessions",
      "selective",
    ],
    [
      "clear",
      "Clear browsing data",
      "button",
      "Closes all tabs and clears cookies, cache and history.",
    ],
  ],
  [
    ["dark", "Force dark mode"],
    ["strength", "Darkening intensity", [0, 100]],
    ["contrast", "Text contrast", [0, 100]],
    [
      "media",
      "Preserve original media",
      "bool",
      "When off, gently dim photos and video.",
    ],
    [
      "on",
      "Always dark",
      "area",
      "One host per line. Native dark styles take priority.",
    ],
    ["off", "Never dark", "area", "One host per line. Overrides Always dark."],
  ],
  [
    ["language", "Target language", "language"],
    ["prompt", "Suggest translating foreign pages"],
    [
      "newTab",
      "Translate in a new tab",
      "bool",
      "Google receives the page URL when you translate.",
    ],
    ["translateClean", "Omit queries and fragments when translating"],
    ["translate", "Translation shortcut", "key"],
  ],
  [
    ["keys", "Keyboard shortcuts", "keys"],
    ["export", "Export settings JSON", "button"],
    ["import", "Import settings JSON", "button"],
    [
      "ua",
      "User-Agent override",
      "text",
      "Applying reloads websites and resets their back stacks.",
    ],
    [
      "dns",
      "DNS over HTTPS",
      "note",
      "Lantern uses the system WebView resolver. Configure encrypted DNS in your operating system.",
    ],
  ],
  [
    ["greeting", "Start Page heading", "text"],
    ["logoVisible", "Lantern mark"],
    ["homeSearch", "Search bar"],
    ["searchShape", "Search shape", ["Rounded", "Pill", "Square"]],
    ["clock", "Clock and date"],
    ["clockFormat", "Clock format", ["24-hour", "12-hour"]],
    ["dateVisible", "Date beside clock"],
    ["dateStyle", "Date format", ["Long", "Short", "Numeric"]],
    ["favorites", "Favorites"],
    ["frequent", "Frequently Visited"],
    ["favNew", "Open favorites in new tabs"],
    ["tileSize", "Favorite icon size", [40, 72]],
    ["maxLinks", "Links per section", [1, 8]],
    ["showSets", "Saved sets on Home"],
    ["hideEmpty", "Hide empty sections"],
  ],
  [
    ["monitor", "Tab activity and memory settings", "monitor"],
    [
      "tabBudget",
      "Target loaded tabs",
      [0, 24],
      "After two minutes in the background, unload the oldest eligible pages above this target. Zero disables the limit. Pages may lose unsaved changes and back history.",
    ],
    [
      "memory",
      "Reduce background memory",
      "bool",
      "Requests lower memory use for hidden WebView2 tabs on Windows.",
    ],
    [
      "lazyRestore",
      "Load restored tabs on demand",
      "bool",
      "Open the selected page first and load the others when selected.",
    ],
    [
      "deferBackground",
      "Limit background loading",
      "bool",
      "Off loads every link you open immediately. On uses the limit below.",
    ],
    [
      "warmLimit",
      "Prepare background tabs",
      [0, 6],
      "Start loading this many links you open in the background. Zero waits for a click. Excludes incognito and restored tabs.",
    ],
    [
      "sleepTabs",
      "Unload idle background tabs",
      "bool",
      "Releases each idle page. Audio stops and unsaved form data and navigation history may be lost.",
    ],
    ["idleMinutes", "Minutes before unloading", [2, 120]],
    [
      "keepAwake",
      "Always keep these sites active",
      "area",
      "One exact hostname per line. Applies to idle unloading.",
    ],
    [
      "fastText",
      "Fast Text",
      "bool",
      "Use local system fonts for article text when the reading font is Website.",
    ],
    [
      "liteFonts",
      "Skip downloadable fonts",
      "bool",
      "Applies on the next page load. Some website icons may disappear.",
    ],
    [
      "liteImages",
      "Skip website images",
      "bool",
      "Save bandwidth on new requests. Reload to restore images.",
    ],
    [
      "liteExempt",
      "Always load the full site",
      "area",
      "One exact hostname per line. Applies to the two data-saving options.",
    ],
    [
      "gpu",
      "Hardware acceleration",
      "gpu",
      "Live control is available in WebKitGTK. Other platforms use engine defaults.",
    ],
  ],
  [
    [
      "about",
      "About Lantern version creator Rudy12 Rust language engine profile credits",
      "about",
    ],
    [
      "checkAtStartup",
      "Check GitHub at startup",
      "bool",
      "Check automatically after launch. Update & close opens the verified installer.",
    ],
  ],
  [
    ["tabs", "Tab bar", ["Compact", "Separate", "Vertical"]],
    ["tabWidth", "Maximum tab width", [120, 300]],
    ["tabIcons", "Show icons in tabs"],
    ["tabClose", "Show tab close buttons", ["Always", "On hover"]],
    ["railWidth", "Vertical tab width", [184, 292]],
    ["railSearch", "Show filter in vertical tabs"],
    ["splitRatio", "Left pane width (%)", [30, 70]],
    ["protectPins", "Unpin before closing a pinned tab"],
    ["dragTabs", "Drag tabs to reorder"],
    [
      "foreground",
      "Switch to tabs opened from links",
      "bool",
      "Middle-click or Ctrl+click a link. Hold Shift to reverse this preference.",
    ],
    ["adjacent", "Place linked tabs next to the current tab"],
    ["middleClose", "Middle-click a tab to close it"],
    [
      "afterClose",
      "When closing the active tab",
      ["Next", "Previous", "Most recent"],
    ],
    ["newHome", "Open homepage in new tabs"],
    ["focusAddress", "Focus address bar on new Start Pages"],
    ["closedLimit", "Recently closed tabs to keep", [1, 40]],
  ],
  [
    ["toolbarOrder", "Customize toolbar", "toolbar"],
    ["toolbarStyle", "Toolbar icons", ["Outline", "Bold", "Accent"]],
    ["showHome", "Home button"],
    ["showBookmarks", "Bookmark button"],
    ["showShield", "Privacy shield"],
    ["showMoon", "Reading button"],
    ["showTranslator", "Translate button"],
    [
      "iconMode",
      "Favorite icons",
      ["Original", "Color", "Monochrome", "Outline"],
      "Right-click a favorite to override its icon, tint or style.",
    ],
    ["iconShape", "Tile shape", ["Rounded", "Circle", "Square", "Bare"]],
    ["showLabels", "Show favorite names"],
    ["fullAddress", "Always show full website address"],
    [
      "showOrigin",
      "Show scheme, host and port when unfocused",
      null,
      "Full address takes precedence.",
    ],
    ["highlightHttp", "Mark unencrypted HTTP addresses"],
    [
      "showIDN",
      "Flag internationalized hostnames",
      null,
      "Highlights encoded xn-- labels in the address bar.",
    ],
  ],
  [
    [
      "engine",
      "Search engine",
      [...Object.keys(engines), "Custom", LOCAL_ENGINE, WEB_ENGINE],
      "Private Web sends submitted words to DuckDuckGo, which can see your IP address. No cookies, profile data or typed drafts are sent with the search. Local stays offline. Neither saves search terms.",
    ],
    [
      "suggestions",
      "Search suggestions",
      "bool",
      "Match open tabs and bookmarks as you type.",
    ],
    [
      "onlineSuggest",
      "Online suggestions",
      "bool",
      "With suggestions on, send partial searches to DuckDuckGo. Off in private windows, Lantern Local and Private Web.",
    ],
    [
      "recentSearches",
      "Show previous searches",
      "bool",
      "Keep up to 20 searches on this device when history is on. Turning this off clears them.",
    ],
    ["custom", "Custom search URL", "text", "Use {q} for the search terms."],
    [
      "searchBangs",
      "Search shortcuts",
      "bool",
      "Start with !g, !ddg, !w, !yt or !gh followed by a space and your query.",
    ],
    ["newSearch", "Open address and search entries in a new tab"],
  ],
  [
    ["zoom", "Default page zoom (%)", [50, 200]],
    [
      "minFont",
      "Minimum article text size",
      [0, 28],
      "Pixels for paragraph and list text. Zero follows the site.",
    ],
    [
      "font",
      "Reading font",
      ["Website", "System", "Georgia", "Verdana", "Monospace"],
    ],
    ["lineSpace", "Reading line spacing", ["Website", "Relaxed", "Wide"]],
    ["underline", "Underline text links"],
    ["reducedMotion", "Reduce page transitions"],
    ["stopAnimations", "Pause CSS animations"],
  ],
  [
    ["theme", "Theme", themeNames],
    ["safariPreset", "Safari theme and start page", "safari"],
    [
      "safariHome",
      "Use Safari Home with the Safari theme",
      "bool",
      "Switch off to keep your current Home layout with Safari colors.",
    ],
    [
      "safariSites",
      "Safari favorites",
      ["Automatic", "My favorites", "Reference"],
    ],
    ["safariWallpaper", "Show wallpaper on Safari Home"],
    ["safariWidgets", "Show additional Home widgets on Safari Home"],
    ["galleryThemes", "Theme library", "palette"],
    ["themeAccent", "Use matching accents on color themes"],
    ["accent", "Accent color", ["Honey", "Blue", "Mint", "Lilac", "Rose"]],
    ["customAccent", "Use personal accent"],
    ["accentHex", "Personal accent", "color"],
    [
      "schedule",
      "Switch themes automatically",
      undefined,
      "Uses local hours from 0 to 23. Choosing a swatch turns off the schedule.",
    ],
    ["dayTheme", "Day theme", themeNames],
    ["dayHour", "Day starts at", [0, 23]],
    ["nightTheme", "Night theme", themeNames],
    ["nightHour", "Night starts at", [0, 23]],
  ],
  [
    [
      "uiFont",
      "Interface typeface",
      ["Clean", "System", "Humanist", "Classic", "Mono"],
    ],
    ["uiSize", "Interface text size", [12, 17]],
    ["tabSize", "Tab title size", [11, 16]],
    ["titleWeight", "Heading weight", [400, 750]],
    ["letterSpace", "Letter spacing (hundredths of an em)", [-3, 5]],
    ["highContrast", "Stronger secondary text"],
  ],
  [
    ["homeStyle", "Home layout", Object.keys(layouts)],
    ["plans", "Layout previews", "plans"],
    ["layout", "Section order", ["Favorites first", "Widgets first"]],
    ["homeWidth", "Home width", [720, 1160]],
    ["topGap", "Top spacing (% of height)", [3, 19]],
    ["columns", "Favorites per row", [4, 10]],
    ["snapshots", "Saved Home setups", "snapshots"],
  ],
  [
    [
      "httpsOnly",
      "Require HTTPS for navigation",
      "bool",
      "Uses HTTPS for public websites. Local development addresses can use HTTP.",
    ],
    [
      "siteDeny",
      "Blocked websites",
      "area",
      "One hostname per line. Includes subdomains. Applies to new navigations and remains active when ad blocking is paused.",
    ],
    [
      "protectLocal",
      "Keep local addresses out of Translate",
      null,
      "Checks localhost, single-label hosts, private IPv4 and local IPv6 addresses. No DNS lookup.",
    ],
    [
      "downloadGuard",
      "Block risky downloads",
      "bool",
      "Reject common installers, executables, scripts and macro-enabled Office formats by filename.",
    ],
    [
      "guardNames",
      "Block misleading filenames",
      null,
      "Reject reserved device names, direction controls and hidden separators in downloads.",
    ],
    [
      "guardArchives",
      "Block common archive downloads",
      null,
      "Includes ZIP, RAR, 7z, TAR and ISO.",
    ],
    [
      "devicePrivacy",
      "Enhanced fingerprint protection",
      "bool",
      "Uses strict canvas, audio and GPU protections and restricts screen details, gamepads and device enumeration. Overrides the Privacy preset. Reloads open pages. Some calls and games may break.",
    ],
    [
      "disableJs",
      "Disable website JavaScript",
      "bool",
      "Reloads open sites and resets their back history. Save your work first. Some sites need scripts to sign in or display content.",
    ],
    ["disableDownloads", "Block all website downloads"],
    [
      "guardHttpFiles",
      "Block HTTP file downloads",
      null,
      "When the engine reports an HTTP source.",
    ],
  ],
  [
    ["denyCamera", "Block camera", "win"],
    ["denyMic", "Block microphone", "win"],
    ["denyLocation", "Block location", "win"],
    ["denyNotifications", "Block notifications", "win"],
    ["denyClipboard", "Block clipboard reads", "win"],
    ["denyFonts", "Block local font enumeration", "win"],
    ["denySensors", "Block other sensors", "win"],
    ["denyMultiple", "Block multiple automatic downloads", "win"],
    ["denyWindows", "Block window management", "win"],
  ],
  [
    ["bundles", "Widget presets", "bundles"],
    ["widgetOrder", "Arrange and show widgets", "widgetOrder"],
    ["cardMode", "Widget layout", ["Glass", "Dividers", "Plain"]],
    ["cardGap", "Widget spacing", [6, 32]],
    ["cardOrder", "First widget", cardKeys],
    ["focusMinutes", "Focus duration in minutes", [1, 90]],
    ["noteLines", "Note height in lines", [2, 8]],
    [
      "maskNote",
      "Hide note until clicked",
      null,
      "Visual privacy only. Notes remain local plaintext.",
    ],
    ["zoneOne", "First clock", Object.keys(zones)],
    ["zoneTwo", "Second clock", Object.keys(zones)],
    ["zoneThree", "Third clock", Object.keys(zones)],
    ["monday", "Calendar weeks start on Monday"],
    ["sessionsGoal", "Daily focus target", [1, 16]],
    ["report", "Privacy Report", "inEditor"],
    ["reading", "Reading List", "inEditor"],
    ["notes", "Quick Note", "inEditor"],
    ["focusTimer", "Focus Timer", "inEditor"],
    ["closed", "Recently Closed", "inEditor"],
    ["recent", "Recent Visits", "inEditor"],
    ["tabStats", "Tab Activity", "inEditor"],
    ...Object.values(extraCards).map(([k, label]) => [k, label, "inEditor"]),
  ],
  [
    ["check", "Filter checker", "filters"],
    [
      "lists",
      "Filter list URLs",
      "area",
      "Up to 12 HTTPS sources. Hosts files, domain and literal path rules, plus cosmetic selectors. See Filter Lab.",
    ],
    [
      "localRules",
      "Personal filters",
      "area",
      "One per line. Examples include ||ads.example^, @@||ok.ads.example^, ||site.example/ads/, news.example##.sponsor and news.example#@#.sponsor. Unsupported syntax is skipped.",
    ],
    [
      "socialBlock",
      "Block selected social embeds",
      null,
      "May hide embedded posts or share buttons.",
    ],
    [
      "hidePromos",
      "Hide common newsletter and app prompts",
      null,
      "Uses CSS. Turn this off if pages leave an overlay behind.",
    ],
  ],
  [
    ["preview", "Liquid Glass preview", "material"],
    [
      "liquidGlass",
      "Liquid Glass",
      "bool",
      "Translucent controls with a refractive edge. Solid surfaces override the effect.",
    ],
    [
      "glassLens",
      "Lens depth",
      [0, 100],
      "Adjust the rounded highlights at the edge of glass surfaces.",
    ],
    [
      "glassLight",
      "Follow pointer",
      "bool",
      "Move the reflection across the toolbar and preview.",
    ],
    ["edgeLight", "Edge highlights", [0, 100]],
    [
      "glassBounce",
      "Spring strength",
      [0, 100],
      "Set to zero for still controls. Follows Reduce Motion.",
    ],
    [
      "glassType",
      "Liquid lettering",
      "bool",
      "Gently stretch and highlight labels when pressing a glass control.",
    ],
    [
      "reduceGlass",
      "Reduce transparency effects",
      "bool",
      "Keep the highlights and skip backdrop blur.",
    ],
    ["blur", "Glass blur", [0, 48]],
    ["opacity", "Glass opacity", [25, 100]],
    ["solid", "Solid surfaces instead of glass"],
    ["animations", "Interface animations"],
    ["motionSpeed", "Animation pace", ["Swift", "Relaxed", "Instant"]],
    ["density", "Interface spacing", ["Compact", "Comfortable"]],
    ["radius", "Corner radius", [4, 26]],
  ],
];
function keyButton(a) {
  return (
    '<button data-key="' +
    a +
    '">' +
    (platform === "macos" ? "⌘" : "Ctrl + ") +
    esc(p.keys[a].toUpperCase()) +
    "</button>"
  );
}
function row([k, label, type, desc]) {
  label = tr(label);
  const inactive =
    lanternSearch(p.engine) &&
    ["onlineSuggest", "recentSearches", "searchBangs"].includes(k);
  if (inactive)
    desc =
      "Off for this engine. Your preference is kept for other search engines.";
  const value = inactive ? false : p[k],
    attrs = ' data-pref="' + k + '" aria-label="' + esc(label) + '" ';
  let control = "";
  if (type === "inEditor" && !$("#search").value.trim()) return "";
  if (type === "safari")
    return (
      '<div class="safariChoice"><div><strong>Safari</strong><small>' +
      tr("Graphite toolbar, favorites and a privacy report") +
      "</small></div>" +
      action("safariTheme", "Apply Safari theme", "layout") +
      "</div>"
    );
  if (type === "monitor") return performancePanel();
  if (type === "toolbar")
    return (
      '<div class="row"><div><strong>' +
      esc(tr("Customize toolbar")) +
      "</strong><small>" +
      esc(tr("Drag buttons anytime or right-click the toolbar.")) +
      "</small></div>" +
      action("arrangeTools", "Customize…", "gallery") +
      "</div>"
    );
  if (type === "material") return glassPreview();
  if (type === "selective") return dataTools();
  if (type === "plans") return layoutPicker();
  if (type === "snapshots") return setupEditor();
  if (type === "widgetOrder") return widgetEditor();
  if (type === "bundles")
    return (
      "<h3>Widget presets</h3><p>Choose a set or arrange individual widgets below. Your tasks, notes and dates stay saved.</p>" +
      presetPicker()
    );
  if (type === "filters") return filterTools();
  if (type === "palette") return paletteGrid();
  if (type === "identityManager") return profilePanel();
  if (type === "about") return about();
  if (type === "gallery") return "<h3>Start Page wallpaper</h3>" + gallery();
  if (type === "keys")
    return (
      '<h3>Keyboard shortcuts</h3><p>Click a shortcut, then press the new combination with Command or Ctrl.</p><div class="group">' +
      Object.keys(p.keys)
        .map(
          (a) =>
            '<div class="row">' +
            esc(a[0].toUpperCase() + a.slice(1)) +
            keyButton(a) +
            "</div>",
        )
        .join("") +
      "</div>"
    );
  if (type === "color")
    control = '<input type="color" ' + attrs + ' value="' + esc(value) + '">';
  else if (type === "key") control = keyButton(k);
  else if (type === "stats") control = stats();
  else if (type === "button")
    control = action(
      k,
      k === "clear" ? "Clear data…" : k === "export" ? "Export…" : "Import…",
    );
  else if (type === "text")
    control = '<input type="text" ' + attrs + ' value="' + esc(value) + '">';
  else if (type === "area")
    control = '<textarea rows="3" ' + attrs + ">" + esc(value) + "</textarea>";
  else if (Array.isArray(type) && typeof type[0] === "number")
    control =
      "<output>" +
      value +
      '</output><input type="range" min="' +
      type[0] +
      '" max="' +
      type[1] +
      '" ' +
      attrs +
      ' value="' +
      value +
      '">';
  else if (
    Array.isArray(type) ||
    type === "strict" ||
    type === "language" ||
    type === "locale"
  ) {
    const choices =
      type === "strict"
        ? { false: "Standard", true: "Strict" }
        : type === "locale"
          ? locales
          : type === "language"
            ? Object.fromEntries(
                Object.entries(languages).sort((a, b) =>
                  a[1].localeCompare(b[1]),
                ),
              )
            : Object.fromEntries(type.map((x) => [x, x]));
    control =
      "<select " +
      attrs +
      ">" +
      Object.entries(choices)
        .map(
          ([v, t]) =>
            '<option value="' +
            v +
            '" ' +
            (v === String(value) ? "selected" : "") +
            ">" +
            esc(tr(t)) +
            "</option>",
        )
        .join("") +
      "</select>";
  } else if (type !== "note")
    control =
      '<input type="checkbox" ' +
      attrs +
      (value ? "checked " : "") +
      (inactive ||
      (type === "gpu" && platform !== "linux") ||
      (type === "win" && platform !== "windows")
        ? "disabled"
        : "") +
      ">";
  return (
    '<div class="row"><div>' +
    label +
    (desc ? "<small>" + esc(tr(desc)) + "</small>" : "") +
    "</div>" +
    control +
    "</div>"
  );
}
groups.push([
  [
    "identityManager",
    "Profiles & Apps",
    "identityManager",
    "installed websites applications sign-ins accounts",
  ],
]);
const sectionOrder = [
  ["Browsing", [0, 21, 11, 9, 7]],
  ["Appearance", [13, 20, 14, 10]],
  ["Home", [6, 15, 1, 18]],
  ["Protection", [2, 16, 17, 19]],
  ["Websites", [3, 12, 4]],
  ["Lantern", [5, 8]],
];
const sectionIndex = sectionOrder.flatMap(([label, ids]) =>
  ids.map((i) => [i, label]),
);
const searchIndex = groups.map((g, i) =>
  g.map((r) =>
    [categories[i][0], ...r, r[0] === "keys" ? Object.keys(defaults.keys) : ""]
      .join(" ")
      .toLowerCase(),
  ),
);
const privateUnavailable = new Set([
  "identityManager",
  "checkAtStartup",
  "onlineSuggest",
  "recentSearches",
  "home",
  "remember",
  "restore",
  "lists",
  "noRemoteArt",
  "wall",
  "rotateArt",
  "historySkip",
  "omitQuery",
  "snapshots",
  "import",
  "selective",
  "clear",
]);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Reuse the most recent static sections. Invalidate the cache on edits.
const panes = new Map();
let paneMotion,
  lastSwitch = -Infinity;
function rows(transition = false) {
  if (transition !== true) panes.clear();
  let box = $("#rows");
  if (transition === true) {
    // Give each section a fresh scroll container without forcing a layout read.
    const next = box.cloneNode(false);
    box.replaceWith(next);
    box = next;
  }
  paneMotion?.cancel();
  if (transition === true) {
    const now = performance.now();
    // Fast keyboard or pointer navigation settles immediately.
    if (
      p.animations &&
      p.motionSpeed !== "Instant" &&
      !reduceMotion.matches &&
      now - lastSwitch > 140
    )
      paneMotion = box.animate([{ opacity: 0.78 }, { opacity: 1 }], {
        duration: p.motionSpeed === "Relaxed" ? 185 : 115,
        easing: "ease-out",
      });
    lastSwitch = now;
  }
  if (transition?.type === "input") box.scrollTop = 0;
  const q = $("#search").value.toLowerCase().trim();
  $("#paneHead").innerHTML =
    "<h2>" +
    esc(tr(q ? "Search results" : categories[category][0])) +
    "</h2>" +
    btn("dismiss", "Close Settings", "close");
  const cacheable =
    !q &&
    !privateMode &&
    ![2, 5, 7, 8, 13, 15, 17, 18, 19, 20, 21].includes(category);
  const cached = cacheable && panes.get(category);
  let html = "";
  let rail = "";
  const cats = $("#cats");
  const reuse = !q && cats.dataset.complete === "true";
  let lastHeading = "";
  if (reuse) {
    cats.querySelector(".selected")?.classList.remove("selected");
    cats
      .querySelector('[data-cat="' + category + '"]')
      ?.classList.add("selected");
  }
  sectionIndex.forEach(([i, heading]) => {
    if (reuse && i !== category) return;
    const g = groups[i];
    const [keyName, ico, color] = categories[i];
    const name = tr(keyName);
    const found = g.filter(
      ([k, , type], j) =>
        (!siteApp ||
          !["identityManager", "clear", "checkAtStartup"].includes(k)) &&
        (type !== "mac" || platform === "macos") &&
        (!privateMode || !privateUnavailable.has(k)) &&
        (!q ||
          searchIndex[i][j].includes(q) ||
          name.toLowerCase().includes(q) ||
          tr(g[j][1]).toLowerCase().includes(q)),
    );
    if (!found.length) return;
    if (!reuse && lastHeading !== heading) {
      rail += '<h3 class="settingHeading">' + tr(heading) + "</h3>";
      lastHeading = heading;
    }
    if (!reuse)
      rail +=
        '<button data-cat="' +
        i +
        '" style="--tag:' +
        color +
        '" class="' +
        (!q && i === category ? "selected" : "") +
        '">' +
        icon(ico) +
        '<span class="glassLabel">' +
        name +
        "</span></button>";
    if (!cached && (q || i === category))
      html +=
        (q ? "<h3>" + name + "</h3>" : "") +
        (i === 17
          ? "<p>Windows WebView2 requests only. Turn off a block to use the engine default. Existing grants may remain active.</p>"
          : "") +
        '<div class="group">' +
        found.map(row).join("") +
        "</div>";
  });
  if (!reuse) {
    cats.innerHTML = rail;
    cats.dataset.complete = String(!q);
  }
  if (siteApp)
    html =
      '<p class="privateMessage">Site app · Settings changes last for this window only.</p>' +
      html;
  if (privateMode)
    html =
      '<p class="privateMessage">Incognito · Changes apply only in this window.</p>' +
      html;
  if (cached) box.replaceChildren(cached);
  else {
    box.innerHTML = html || "<p>" + tr("No matching settings") + "</p>";
    if (cacheable) {
      if (panes.size >= 4) panes.delete(panes.keys().next().value);
      panes.set(category, box.firstElementChild);
    }
  }
}
function settings(i = 0) {
  if (i === 21 && (siteApp || privateMode)) return;
  if (!siteApp && !privateMode && (i === 21 || $("#settings").hidden))
    libraryCommand("list");
  const opening = $("#settings").hidden;
  if (
    !opening &&
    i === category &&
    !$("#search").value &&
    !binding &&
    !$("#rows [data-act=confirm]")
  )
    return;
  retirePanel();
  if (opening) $("#rows").scrollTop = 0;
  if ($("#pop").firstChild) $("#pop").replaceChildren();
  $("#pop").classList.remove("editor", "quick");
  binding = "";
  popup = "";
  category = i;
  $("#search").value = "";
  $("#pop").hidden = true;
  $("#settings").hidden = $("#backdrop").hidden = false;
  rows(!opening);
  if (opening || !$("#cats .selected"))
    $("#cats .selected")?.scrollIntoView({ block: "nearest" });
  if (opening) layout();
}
function toggleLibrary(bookmarks = false) {
  if (!side && bookmarks) librarySection = "bookmarks";
  side = popup === "menu" || !side;
  if (busy()) {
    dismiss();
    if (side) floating.animate($("aside"));
    return;
  }
  const panel = $("aside");
  const exitMotion = !side && floating.animate(panel, true);
  panel.hidden = !side;
  if (side) {
    library();
    floating.animate(panel);
  } else {
    libraryObserver?.disconnect();
    libraryObserver = null;
    panel.replaceChildren();
  }
  const button = $("#bar [data-act=bookmark]");
  button.setAttribute("aria-expanded", String(side));
  button.classList.toggle("selected", side);
  // Keep the native page from covering the library until it has slid away.
  if (exitMotion && current.url) {
    const tab = current;
    const finish = () => {
      if (!side && current === tab && !busy()) layout(true);
    };
    exitMotion.finished.then(finish, finish);
  } else layout(true);
}
function act(a) {
  if (a === "profiles" || a === "installApp") {
    settings(21);
    if (a === "installApp")
      $("#identityPanel .appOffer")?.scrollIntoView({ block: "center" });
    return;
  }
  if (a === "appHome" && siteApp) {
    dismiss();
    go(siteApp.url);
    return;
  }
  if (a === "close" && siteApp && tabs.length === 1) return send("quit");
  if (a === "releaseAction") return updateAction();
  if (a === "arrangeTools") return toolbar.mode(true);
  switch (a) {
    case "releaseIdle":
    case "glassToggle":
    case "safariTheme":
    case "clearClosed":
    case "safariEdit":
    case "display":
    case "perf":
    case "keepHost":
    case "liteSite":
    case "leanPreset":
      return performanceAction(a);
    case "studio":
      return settings(15);
    case "widgets":
      return settings(18);
    case "repairBlock":
      p.block = true;
      p.cosmetic = true;
      if (here()) setDomain("allow", false);
      save();
      dismiss();
      notice(
        "Blocking enabled. Reload existing pages to recheck their requests.",
      );
      return;
    case "lab":
      return settings(19);
    case "refreshLists":
      if (!p.lists.trim())
        return notice("Add a filter source in Privacy & Adblock first.");
      return send("refreshLists");
    case "prevMonth":
    case "nextMonth":
    case "thisMonth":
      monthDelta =
        a === "thisMonth" ? 0 : monthDelta + (a === "prevMonth" ? -1 : 1);
      $("#month").innerHTML = monthly();
      return;
    case "expandHome":
      expanded = !expanded;
      return start();
    case "clearDone":
      db.tasks = db.tasks.filter((t) => !t.done);
      return renderTasks();
    case "toggleRail":
      return toggleLayout();
    case "cleanup":
      return cleanup();
    case "pinTarget":
      return pinTab(menuTab);
    case "join":
      return splitWith(menuTab);
    case "split":
      return commands(true);
    case "swap":
      pair?.reverse();
      return draw();
    case "unsplit":
      pair = null;
      return dismiss();
    case "commands":
      return commands();
    case "themes":
      return settings(13);
    case "sets":
      return sets();
    case "overview":
      overview();
      break;
    case "uploadMark":
      uploadMark();
      break;
    case "removeFav":
      db.bookmarks.splice(editing, 1);
      save();
      dismiss();
      break;
    case "duplicate":
      selectTab(add(menuTab.url));
      break;
    case "closeTarget":
      closeTab(menuTab);
      break;
    case "moveLeft":
      reorder(menuTab, -1);
      break;
    case "moveRight":
      reorder(menuTab, 1);
      break;
    case "unload":
      send("drop", menuTab.id);
      menuTab.sleep = true;
      dismiss();
      break;
    case "focusStart":
      focusAction();
      break;
    case "focusReset":
      focusAction(true);
      break;
    case "submitHome":
      submitHome();
      break;
    case "addFavorite":
      showFavoriteForm();
      break;
    case "storeFavorite":
      storeFavorite();
      break;
    case "about":
      settings(8);
      break;
    case "customize":
      settings(6);
      break;
    case "performance":
      settings(7);
      break;
    case "readLater":
      if (current.url && !db.reading.some((x) => x.url === current.url))
        db.reading.unshift({
          url: current.url,
          title: current.title || here(),
        });
      save();
      dismiss();
      notice("Saved to Reading List");
      break;
    case "reopen":
      if (recentlyClosed.length) go(recentlyClosed.shift().url, true);
      break;
    case "privateWindow":
      if (busy()) dismiss();
      send("privateWindow");
      break;
    case "new":
      selectTab(add(p.newHome ? p.home : ""));
      if (!current.url && p.focusAddress) act("address");
      break;
    case "start":
      if (current.localTerm) {
        delete current.web;
        delete current.localTerm;
        delete current.localScope;
        current.title = "";
      }
      if (current.url) {
        const index = tabs.indexOf(current);
        send("drop", current.id);
        current = tabs[index] = {
          id: ++serial,
          pinned: current.pinned,
          url: "",
          title: "",
          count: 0,
          last: Date.now(),
        };
      }
      selectTab(current);
      break;
    case "close":
      closeTab(current);
      break;
    case "address":
      send("focus");
      field.focus();
      field.select();
      break;
    case "reload":
    case "back":
    case "forward":
      if (busy()) dismiss();
      send(a, current.id);
      break;
    case "min":
    case "max":
    case "quit":
      if (a === "quit" && (noteTimer || statsTimer)) save();
      send(a);
      break;
    case "sidebar":
      return toggleLibrary();
    case "clearTransfers":
      send("forgetFiles");
      for (const [id, item] of transfers)
        if (item.status !== "Downloading") transfers.delete(id);
      return renderTransfers();
    case "transfers":
    case "menu":
    case "shield":
    case "gallery":
    case "dark":
      if (a === "gallery" && safariHomeActive()) return settings(13);
      pop(a);
      break;
    case "settings":
      settings();
      break;
    case "privacy":
      settings(2);
      break;
    case "reading":
      settings(3);
      break;
    case "dismiss":
      dismiss();
      break;
    case "bookmark":
      return toggleLibrary(true);
    case "saveFavorite": {
      if (!current.url) {
        side = true;
        dismiss();
        break;
      }
      const i = db.bookmarks.findIndex((b) => b.url === current.url);
      if (i >= 0) db.bookmarks.splice(i, 1);
      else
        db.bookmarks.push({ title: current.title || here(), url: current.url });
      save();
      dismiss();
      notice(i >= 0 ? "Removed from Favorites" : "Added to Favorites");
      break;
    }
    case "translate":
      if (current.url && p.protectLocal && localName(here())) {
        dismiss();
        return notice("Translation disabled for this local address.");
      }
      if (current.url)
        go(
          translated(
            p.translateClean ? trimPrivate(current.url) : current.url,
            p.language,
          ),
          p.newTab,
        );
      break;
    case "upload":
      $("#photo").click();
      break;
    case "local":
      wall("Local");
      break;
    case "export":
      send("export", p);
      break;
    case "import":
      $("#import").click();
      break;
    case "clear":
      $("#rows").innerHTML =
        "<h3>Clear browsing data?</h3><p>This closes all tabs and requests deletion of cookies, cache and history. Favorites and settings stay here.</p>" +
        action("confirm", "Clear everything listed") +
        action("privacy", "Cancel");
      break;
    case "confirm":
      send("clear");
      break;
  }
}
function wall(name) {
  p.rotateArt = "Fixed";
  p.wall = name;
  if (safariHomeActive()) p.safariWallpaper = true;
  save();
  theme();
  if (popup) dismiss();
  else rows();
}
function setDomain(k, flag) {
  p[k] = domains(p[k])
    .filter((h) => h !== here())
    .concat(flag ? [here()] : [])
    .join("\n");
}
function validPrefs(raw) {
  const clean = JSON.parse(JSON.stringify(defaults));
  for (const [k, , type] of [
    ...groups.flat(),
    ["widgetPositions"],
    ["favorites"],
    ["frequent"],
    ["report"],
  ]) {
    if (!(k in raw) || !(k in defaults) || k === "keys") continue;
    const val = raw[k];
    if (k === "toolbarOrder" && (!val || toolbar.decode(val).join(" ") !== val))
      continue;
    if (
      k === "widgetPositions" &&
      (typeof val !== "string" ||
        val.length > cardKeys.length ||
        /[^ALCR]/.test(val))
    )
      throw Error(k);
    if (
      k === "widgetOrder" &&
      (typeof val !== "string" ||
        val.length > 500 ||
        (val && val.split(",").some((key) => !cardKeys.includes(key))))
    )
      throw Error(k);

    if (k === "localRules" && val.length > 50000) throw Error(k);
    if (
      k === "siteDeny" &&
      domains(val).some(
        (h) =>
          h.length > 253 ||
          !h.split(".").every((part) => /^[a-z0-9-]{1,63}$/.test(part)),
      )
    )
      throw Error(k);
    if (
      k === "liteExempt" &&
      domains(val).some((h) => !/^[a-z0-9.-]+$/.test(h))
    )
      throw Error(k);
    if (k === "lists" && domains(val).length > 12) throw Error(k);
    if (type === "color" && !goodColor(val)) throw Error(k);
    if (typeof val === "number" && !Number.isSafeInteger(val)) throw Error(k);
    if (typeof val !== typeof defaults[k]) throw Error(k);
    if (
      Array.isArray(type) &&
      (typeof val === "number"
        ? val < type[0] || val > type[1]
        : !type.includes(val))
    )
      throw Error(k);
    if (
      (k === "uiLanguage" && !Object.hasOwn(locales, val)) ||
      (k === "language" && !Object.hasOwn(languages, val)) ||
      (k === "wall" && !Object.hasOwn(walls, val) && val !== "Local")
    )
      throw Error(k);
    if (
      (k === "home" && val && !safeUrl(val)) ||
      (k === "custom" && (!safeUrl(val) || !val.includes("{q}"))) ||
      (k === "ua" && /[\r\n]/.test(val)) ||
      (k === "lists" &&
        val.trim() &&
        val
          .trim()
          .split(/\s+/)
          .some((s) => !safeUrl(s).startsWith("https://")))
    )
      throw Error(k);
    clean[k] = val;
  }
  for (const a of Object.keys(defaults.keys)) {
    const v = raw.keys?.[a] ?? defaults.keys[a];
    if (typeof v !== "string" || !/^(Shift\+)?[a-z0-9,]$/.test(v))
      throw Error("shortcut");
    clean.keys[a] = v;
  }
  if (
    new Set(Object.values(clean.keys)).size !== Object.keys(clean.keys).length
  )
    throw Error("duplicate shortcut");
  if (privateMode)
    Object.assign(clean, {
      checkAtStartup: false,
      onlineSuggest: false,
      recentSearches: false,
      remember: false,
      restore: false,
      home: "",
      noRemoteArt: true,
      lists: "",
      wall: "Mist",
      rotateArt: "Fixed",
    });
  return clean;
}
function change(e) {
  panes.clear();
  const t = e.target,
    k = t.dataset.pref;
  if (t.dataset.placeKey) {
    const index = cardKeys.indexOf(t.dataset.placeKey);
    if (index < 0 || !["A", "L", "C", "R"].includes(t.value)) return;
    const picks = [...p.widgetPositions.padEnd(cardKeys.length, "A")];
    picks[index] = t.value;
    p.widgetPositions = picks.join("");
    save();
    if (!current.url) start();
    return;
  }
  if (t.id === "siteDark") {
    setDomain("on", t.value === "on");
    setDomain("off", t.value === "off");
  } else if (k === "pause") setDomain("allow", t.checked);
  else if (k) {
    const value =
      k === "strict"
        ? t.value === "true"
        : t.type === "checkbox"
          ? t.checked
          : t.type === "range"
            ? +t.value
            : t.value;
    try {
      const check = validPrefs({ ...p, [k]: value });
      p[k] = check[k];
      if (k === "theme") p.schedule = false;
    } catch {
      notice("Check the value for " + k);
      t.value = p[k];
      return;
    }
    if (t.type === "range") t.previousElementSibling.value = value;
  } else return;
  if (k === "uiLanguage") {
    localizeChrome();
    tabSignature = "";
    updateBar();
    rows();
  }
  if (k === "disableJs") releasePrime();
  if (k === "warmLimit" || k === "deferBackground") prepareBackground();
  if (k === "liquidGlass" && p.liquidGlass) p.solid = false;
  if (k === "solid" && p.solid) p.liquidGlass = false;
  if (k === "homeStyle") {
    expanded = false;
    if (safariHomeActive()) p.safariHome = false;
  }
  if (k === "shieldDetails" && !p.shieldDetails) resetReport();
  if (k === "historyLimit" && e.type === "change")
    db.history = db.history.slice(0, p.historyLimit);
  if (
    t.type === "range" &&
    e.type === "input" &&
    ["glassBounce", "edgeLight"].includes(k)
  ) {
    if (k === "edgeLight")
      document.documentElement.style.setProperty(
        "--edge",
        String(p.edgeLight / 100),
      );
    glassMotion.preview();
    return;
  }
  if (t.type === "range" && e.type === "input") {
    // Preview chrome locally while dragging. Commit once on change.
    theme();
  } else {
    save();
    theme();
  }
  if (
    [
      "dayHour",
      "nightHour",
      "schedule",
      "nightTheme",
      "dayTheme",
      "theme",
    ].includes(k) &&
    e.type === "change"
  ) {
    document
      .querySelectorAll("[data-palette]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.palette === effectiveTheme()),
      );
    if ($("[data-pref=schedule]"))
      $("[data-pref=schedule]").checked = p.schedule;
  }
  if (["glassBounce", "glassType", "edgeLight"].includes(k))
    glassMotion.preview();
  if (k === "focusMinutes") focusAction(true);
  if (!current.url && k !== "note" && e.type !== "input") start();
  if (["fullAddress", "showOrigin", "highlightHttp", "showIDN"].includes(k))
    updateBar();

  if (k === "homeStyle") {
    expanded = false;
    rows();
  }
  if (k && cardKeys.some((x) => (originalCards[x] || extraCards[x]?.[0]) === k))
    document
      .querySelectorAll('[data-pref="' + k + '"]')
      .forEach((el) => (el.checked = !!p[k]));
  if (["liquidGlass", "solid", "safariHome", "safariSites"].includes(k)) rows();
  if (k === "engine") {
    completion.close();
    privateWeb.reset();
    rows();
    updateBar();
    if (!current.url) start();
  }
  if (k === "remember" && !p.remember) {
    recentlyClosed = [];
    resetReport();
    if (!current.url) start();
  }
  if (["noRemoteArt", "cardOrder"].includes(k)) rows();

  if (["liquidGlass", "solid"].includes(k)) glassMotion.preview();
  if (k === "pause" && $("#shieldState"))
    $("#shieldState").outerHTML = shieldSummary();
  if (k === "tabs") side = false;
  if (
    [
      "tabs",
      "railWidth",
      "railSearch",
      "dragTabs",
      "protectPins",
      "tabIcons",
      "iconMode",
      "density",
    ].includes(k)
  ) {
    updateBar();
    layout();
  }
}
const moveSlider = frameBatch((e) => {
  if (e.target.isConnected && e.target.value !== e.target.dataset.applied) {
    change(e);
    e.target.dataset.applied = e.target.value;
  }
});
document.addEventListener("change", (e) => {
  if (e.target.type === "range" && e.target.dataset.applied === e.target.value)
    return;
  change(e);
  if (e.target.type === "range") e.target.dataset.applied = e.target.value;
});
document.addEventListener("input", (e) => {
  if (e.target.type === "range") moveSlider(e);
});
$("#search").oninput = burst(() => {
  if (!$("#settings").hidden) rows({ type: "input" });
});
reduceMotion.onchange = () => paneMotion?.cancel();
$("#photo").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
    f.size > 5000000
  )
    return notice("Choose a PNG, JPEG or WebP under 5 MB");
  const reader = new FileReader();
  reader.onload = () => {
    hasLocal = true;
    db.image = reader.result;
    send("wallpaper", db.image);
    wall("Local");
  };
  reader.readAsDataURL(f);
  e.target.value = "";
};
$("#import").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 500000) throw Error("file size");
    const next = validPrefs(JSON.parse(await f.text()));
    db.prefs = p = next;
    privateWeb.reset();
    completion.close();
    completion.clean();
    localizeChrome();
    theme();
    tabSignature = "";
    save();
    draw();
    rows();
    notice("Settings imported");
  } catch (err) {
    notice("Invalid settings: " + err.message);
  }
  e.target.value = "";
};
let binding = "";
document.addEventListener("click", (e) => {
  const hit = (q) => e.target.closest(q);
  if (hit("[data-identity]")) return identityAction(hit("[data-identity]"));
  let t;
  if ((e.ctrlKey || e.metaKey) && targetLink(e.target)) {
    e.preventDefault();
    openLink(targetLink(e.target), e.shiftKey ? !p.foreground : p.foreground);
    return;
  }
  if (homeClick(hit)) return;
  if ((t = hit("[data-palette]"))) {
    p.theme = t.dataset.palette;
    p.schedule = false;
    save();
    theme();
    rows();
    return;
  }
  if ((t = hit("[data-lib-remove]"))) {
    if (librarySection === "history") persistedHistory = null;
    db[librarySection].splice(+t.dataset.libRemove, 1);
    save();
    libraryItems();
    if (!current.url) start();
    else refreshAddress();
    return;
  }
  if ((t = hit("[data-restore-set]")))
    return restoreSet(db.collections[+t.dataset.restoreSet]);
  if ((t = hit("[data-edit]"))) return showFavoriteForm(+t.dataset.edit);
  if ((t = hit("[data-unread]"))) {
    db.reading.splice(+t.dataset.unread, 1);
    save();
    start();
  } else if (hit("#backdrop")) dismiss(true);
  else if ((t = hit("[data-key]"))) {
    binding = t.dataset.key;
    t.textContent = "Press keys…";
  } else if ((t = hit("[data-cat]"))) settings(+t.dataset.cat);
  else if ((t = hit("[data-wall]"))) wall(t.dataset.wall);
  else if ((t = hit("[data-remove]"))) {
    db.bookmarks.splice(+t.dataset.remove, 1);
    save();
    draw();
  } else if ((t = hit("[data-list]")))
    go(db[t.dataset.list][+t.dataset.index].url);
  else if ((t = hit("[data-url]")))
    go(
      t.dataset.url,
      t.classList.contains("webHit") ||
        (p.favNew && t.hasAttribute("data-fav")),
    );
  else if ((t = hit("[data-close]")))
    closeTab(tabs.find((v) => v.id === +t.dataset.close));
  else if ((t = hit("[data-tab]"))) selectTab(tabsById.get(+t.dataset.tab));
  else if ((t = hit("[data-act]"))) act(t.dataset.act);
});
$("#titleStrip").onmousedown = $("#bar").onmousedown = (e) => {
  if (e.button === 0 && !e.target.closest("button,input,.tab"))
    send(platform === "windows" && e.detail === 2 ? "max" : "drag");
};
field.onfocus = () => {
  if (!$("#suggest").hidden && completion.anchor() === field.parentElement)
    return;
  field.value = current.url;
  field.select();
};
field.onblur = () => {
  if ($("#suggest").hidden || document.hasFocus())
    field.value = displayAddress();
};
field.onkeydown = (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter") completion.submit(field);
};
field.oncontextmenu = (e) => {
  if (current.url) {
    e.preventDefault();
    pop("context", [e.clientX, e.clientY]);
  }
};
function shortcut(key) {
  if (tabKey(key)) return true;
  const a = Object.keys(p.keys).find((a) => p.keys[a] === key);
  if (!a && key === "Shift+n") {
    act("privateWindow");
    return true;
  }
  if (!a && key === "j") {
    if (!$("#settings").hidden) dismiss();
    pop("transfers");
    return true;
  }
  if (a) {
    if (busy()) dismiss();
    act(a === "bookmark" ? "saveFavorite" : a);
    return true;
  }
}

document.addEventListener("input", (e) => {
  if (e.target === field || e.target.id === "homeSearch") {
    if (!e.isComposing) completion.update(e.target);
    return prepareFirstSearch(e.target);
  }
  if (e.target.id === "note") {
    db.note = e.target.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(save, 300);
  }
});
document.addEventListener("focusout", (e) => {
  if (e.target.id === "note" && noteTimer) save();
});
document.onkeydown = (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter" && e.target.id === "homeSearch") return submitHome();
  if (
    e.key === "Enter" &&
    popup === "favorite" &&
    e.target.matches("#favTitle,#favUrl")
  )
    return storeFavorite();
  if (e.key === "Escape") {
    if (binding) {
      binding = "";
      rows();
    } else if (busy()) dismiss(true);
    else if (side) act("sidebar");
    else field.blur();
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat) return;
  const key = (e.shiftKey ? "Shift+" : "") + e.key.toLowerCase();
  if (binding && /^(Shift\+)?[a-z0-9,]$/.test(key)) {
    e.preventDefault();
    if (Object.values(p.keys).includes(key)) notice("Shortcut already in use");
    else {
      p.keys[binding] = key;
      save();
    }
    binding = "";
    rows();
  } else if (shortcut(key)) e.preventDefault();
};
function localizeChrome() {
  setLocale(p.uiLanguage);
  const lang = document.documentElement.lang;
  zoneClocks.clear();
  weekday = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  clockKey = "";
  $("#railFind").placeholder = tr("Search tabs");
  $("#cats").dataset.complete = "false";
  $("#rail h2").textContent = tr("Settings");
  $("#search").placeholder = tr("Search settings");
  $("#suggest").setAttribute("aria-label", tr("Search suggestions"));
  field.placeholder = tr("Search or enter website name");
  field.setAttribute("aria-label", field.placeholder);
  $("#shield").title = tr("Privacy Report");
  const mark = $("#brandMark");
  mark.innerHTML = logoHTML + "<span></span>";
  mark.lastChild.textContent = privateMode
    ? tr("Incognito")
    : siteApp?.name ||
      (identity.id !== "default" && identity.name
        ? "Lantern · " + identity.name
        : "Lantern");
  if (platform === "linux" && $("#lights"))
    $("#titleStrip").prepend($("#lights"));
  $("#privateBar span").textContent = tr("Incognito");
  $("#privateBar button").textContent = tr("Close window");
  if (platform === "windows") {
    document.body.classList.add("windows");
    $("#lights")?.remove();
    let controls = $("#caption");
    if (!controls) {
      controls = document.createElement("div");
      controls.id = "caption";
      $("#titleStrip").append(controls);
    }
    const max = document.body.classList.contains("maximized");
    controls.innerHTML = [
      ["min", "Minimize", "M1 6.5h10"],
      [
        "max",
        max ? "Restore" : "Maximize",
        max ? "M.5 3.5h8v8h-8z M3.5 3V.5h8v8H9" : "M1.5 1.5h9v9h-9z",
      ],
      ["quit", "Close window", "M1 1l10 10M11 1L1 11"],
    ]
      .map(
        ([key, title, path]) =>
          '<button data-act="' +
          key +
          '" title="' +
          tr(title) +
          '" aria-label="' +
          tr(title) +
          '"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="' +
          path +
          '"/></svg></button>',
      )
      .join("");
  }
  $("#railTop").innerHTML =
    "<strong>" +
    tr("Tabs") +
    "</strong>" +
    btn("overview", "Search all tabs", "search") +
    btn("new", "New tab", "new");
  $("#railBottom").innerHTML =
    '<span id="railSummary"></span>' +
    action("cleanup", "Review tabs", "review") +
    action("sets", "Saved tab sets", "overview") +
    action("toggleRail", "Horizontal tabs", "sidebar");
  $("#leading").replaceChildren($("#shield"));
  $("#left").innerHTML =
    btn("sidebar", "Toggle sidebar") +
    btn("back") +
    btn("forward") +
    btn("start", "Home", "home");
  $("#right").innerHTML =
    btn("bookmark", "Bookmarks and History") +
    btn("transfers", "Downloads") +
    btn("overview", "Search open tabs", "overview") +
    btn("new", "New tab") +
    btn("menu", "Menu");
  $("#tools").innerHTML =
    btn("translate", "Send page URL to Google Translate") +
    btn("dark", "Website appearance") +
    btn("reload");
  toolbar.bind();
  if (siteApp) {
    const home = document.createElement("button");
    home.dataset.act = "appHome";
    home.className = "siteCaption";
    home.title = "Return to " + siteApp.url;
    home.textContent = siteApp.name;
    $("#left").append(home);
  }
  if (transfers.size) renderTransfers();
  $("#arrangeBar span").textContent = tr(
    "Drag to rearrange, or select two buttons. Use ← and → to move.",
  );
  $("#resetTools").textContent = tr("Restore default");
  $("#doneTools").textContent = tr("Done");
  $("#shield").setAttribute("aria-label", tr("Privacy Report"));
  $("#gallery").innerHTML = icon("gallery") + tr("Customize");
}
function init(state, os) {
  document.body.removeAttribute("inert");
  document.getElementById("startup")?.remove();
  platform = os;
  document.body.classList.toggle("linux", os === "linux");
  document.body.classList.toggle("mac", os === "macos");
  db = {
    setups: [],
    tasks: [],
    week: {},
    sessions: 0,
    focusDay: "",
    reading: [],
    note: "",
    bookmarks: initial.map((b) => ({ ...b })),
    history: [],
    session: [],
    collections: [],
    total: 0,
    today: 0,
    ...state,
  };
  if ((db.designVersion || 0) < 3) {
    if (
      db.prefs?.keys?.translate === "Shift+t" &&
      db.prefs.keys.reopen === "Shift+e"
    ) {
      db.prefs.keys.translate = "Shift+e";
      db.prefs.keys.reopen = "Shift+t";
    }
    if (db.prefs && !db.prefs.iconMode)
      db.prefs.iconMode = db.prefs.mono === false ? "Color" : "Original";
    db.designVersion = 3;
  }

  try {
    const oldKeys = state.prefs?.keys;
    if (oldKeys && !oldKeys.commands && Object.values(oldKeys).includes("k"))
      oldKeys.commands = [
        "Shift+k",
        "j",
        "y",
        "u",
        "i",
        "o",
        "p",
        "q",
        "a",
        "s",
        "b",
        "m",
      ].find((k) => !Object.values(oldKeys).includes(k));
    p = db.prefs = validPrefs(state.prefs || {});
  } catch {
    p = db.prefs = validPrefs({});
    notice("Invalid preferences. Using defaults.");
  }
  completion.clean();
  localizeChrome();
  theme();
  if (typeof ResizeObserver !== "undefined") {
    const header = $("header");
    const observer = new ResizeObserver(
      frameBatch((entries) => {
        if (!header.isConnected) return observer.disconnect();
        const height = Math.round(
          entries[0].borderBoxSize?.[0]?.blockSize || header.offsetHeight,
        );
        if (height && height !== toolbarHeight) {
          toolbarHeight = height;
          layout(true);
        }
      }),
    );
    observer.observe(header);
  }
  send("configure", p);
  if (!privateMode && p.checkAtStartup)
    setTimeout(() => updateAction(true), 10000);
  if (siteApp) add(siteApp.url);
  else if (p.restore && db.session.length) {
    const selected = Math.min(db.selected || 0, db.session.length - 1);
    db.session.forEach((url, i) => add(url, p.lazyRestore && i !== selected));
    current = tabs[selected];
    const pins = Number.isSafeInteger(db.pinCount)
      ? Math.min(tabs.length, db.pinCount)
      : 0;
    for (let i = 0; i < pins; i++) tabs[i].pinned = true;
  } else add(p.home);
  draw();
  function maintenance() {
    if (
      p.schedule &&
      effectiveTheme() !== document.documentElement.dataset.activeTheme
    ) {
      theme();
      if (!current.url) start();
      document
        .querySelectorAll("[data-palette]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            b.dataset.palette === effectiveTheme(),
          ),
        );
    }
    const newDay = db.date !== day();
    if (!current.url && !current.localTerm && p.clock && !document.hidden)
      clock();
    if (
      p.rotateArt !== "Fixed" &&
      (!safariHomeActive() || p.safariWallpaper) &&
      document.documentElement.dataset.art !== effectiveWall()
    )
      paintWall();
    if (
      tabs.length > 1 &&
      (p.sleepTabs || (p.tabBudget && tabs.length > p.tabBudget))
    )
      unloadIdle();
    if (db.date !== day()) {
      today();
      document
        .querySelectorAll("[data-today]")
        .forEach((el) => (el.textContent = 0));
      save();
    }
    if (!current.url && !current.localTerm && !document.hidden) {
      updateWidgets(newDay);
      if (newDay) updateReport();
    }
    setTimeout(maintenance, 60050 - (Date.now() % 60000));
  }
  maintenance();
  // Some engines throttle animation callbacks until the first reveal.
  let presented = false;
  const present = () => {
    if (!presented) {
      presented = true;
      send("present");
    }
  };
  requestAnimationFrame(() => requestAnimationFrame(present));
  setTimeout(present, 120);
}
window.receive = ([kind, id, value, finished]) => {
  if (kind === "webAnswer") return privateWeb.receive(id, value, finished);
  if (kind === "suggestions") return completion.results(id, value);
  if (kind === "panelAction") return floating.action(id, value);
  if (kind === "outside") return floating.outside();
  if (kind === "blockBatch") {
    for (const [tab, count, host] of id) receive(["blocked", tab, count, host]);
    return;
  }
  if (kind === "maximized") {
    document.body.classList.toggle("maximized", !!id);
    const button = $("#caption [data-act=max]");
    if (button) {
      button.title = tr(id ? "Restore" : "Maximize");
      button.setAttribute("aria-label", button.title);
      button
        .querySelector("path")
        .setAttribute(
          "d",
          id ? "M.5 3.5h8v8h-8z M3.5 3V.5h8v8H9" : "M1.5 1.5h9v9h-9z",
        );
    }
    return;
  }
  if (kind === "init") {
    version = finished?.version || version;
    engineVersion = finished?.engine || "";
    document.body.toggleAttribute(
      "data-native-flyouts",
      finished?.nativeFlyouts === true,
    );
    document.body.toggleAttribute(
      "data-clip-flyouts",
      finished?.clipFlyouts === true,
    );
    privateMode = finished?.private === true;
    identity = {
      id: finished?.profileId || "default",
      name: finished?.profileName || "Default",
    };
    siteApp = privateMode ? null : finished?.siteApp || null;
    document.body.classList.toggle("siteApp", !!siteApp);
    if (siteApp) {
      document.title = siteApp.name + " · " + identity.name;
      id = {
        prefs: {
          ...id?.prefs,
          restore: false,
          remember: false,
          checkAtStartup: false,
          home: siteApp.url,
          tabs: "Separate",
          showOrigin: true,
          onlineSuggest: false,
          recentSearches: false,
        },
        designVersion: 3,
        bookmarks: [],
      };
    }
    document.documentElement.classList.toggle("incognito", privateMode);
    $("#privateBar").hidden = !privateMode;
    if (privateMode) {
      document.title = "Lantern — Incognito";
      id = { prefs: id?.prefs || {}, designVersion: 3, bookmarks: [] };
    }
    hasLocal = !privateMode && !!finished?.hasLocal;
    return init(id, value);
  }
  if (kind === "localArt") {
    localPending = false;
    if (!db.image) {
      if (typeof id === "string" && id.startsWith("data:image/")) db.image = id;
      else {
        hasLocal = false;
        notice("Could not read the saved wallpaper.");
      }
      paintWall();
    }
    return;
  }
  if (kind === "libraryState" || kind === "libraryError") {
    libraryBusy = false;
    if (kind === "libraryState") {
      shelf = id;
      identity = id.profiles.find((p) => p.id === identity.id) || identity;
    } else shelf.message = id;
    const panel = $("#identityPanel");
    if (panel) {
      const oldName = $("#profileLabel")?.value;
      const appName = $("#appName")?.value;
      panel.outerHTML = profilePanel();
      if (kind === "libraryError") {
        if ($("#profileLabel") && oldName) $("#profileLabel").value = oldName;
        if ($("#appName") && appName) $("#appName").value = appName;
      }
    }
    if (shelf.message && !panel) notice(shelf.message);
    return;
  }
  if (kind === "update") {
    if (privateMode) return;
    releaseState = id;
    releaseInfo = value || "";
    releaseSize = finished || 0;
    refreshUpdate();
    if (!$("#softwareUpdate") && id === "available")
      notice("Lantern " + value + " available · Settings → About Lantern");
    if (!$("#softwareUpdate") && id === "error" && releaseUserAction)
      notice(value);
    return;
  }
  if (kind === "transfers") return updateTransfers(id);
  if (onShieldMessage(kind, id, value)) return;
  if (kind === "notice") return notice(id);
  if (kind === "cleared") {
    completion.close();
    db.searches = [];
    resetReport();
    for (const [key, item] of transfers)
      if (item.status !== "Downloading") transfers.delete(key);
    pair = null;
    tabs = [];
    ruleResult = "";
    db.history = [];
    libraryQuery = "";
    $("#railFind").value = "";
    recentlyClosed = [];
    selectTab(add());
    if (!p.restore) save();
    notice("History cleared. WebView data deletion requested.");
    return;
  }
  const tab = tabsById.get(id) ?? tabs.find((t) => t.id === id);
  if (!tab || tab.sleep) return;
  if (kind === "refused") {
    if (tab.url !== finished) return;
    tab.url = safeUrl(value) || "";
    tab.title = "";
    if (tab === current) field.blur();
    draw();
    if (p.restore) save();
    return;
  }
  if (kind === "guard") {
    if (value === "ready") {
      tab.ready = false;
      tab.edited = false;
      tab.playing = false;
    }
    if (value === "edit") tab.edited = true;
    if (value === "play") tab.playing = true;
    if (value === "quiet") tab.playing = false;
    if (value === "safe") tab.ready = true;
    updateMonitor();
    return;
  }
  if (kind === "activate" && !busy() && pair?.includes(tab)) {
    current.last = Date.now();
    current = tab;
    field.blur();
    updateBar();
    if (p.restore) commitSelection();
    return;
  }
  if (kind === "title") {
    if (tab.title === value) return;
    tab.title = value;
    if (tab === current) updateCaption();
    const node = tabNodes.get(tab);
    if (node) {
      node.label = value;
      node.querySelector(".clip").textContent =
        value || host(tab.url) || "Start Page";
      if (vertical() && $("#railFind").value) applyRailFilter();
      if (tab.pinned && $("#pinnedLinks"))
        $("#pinnedLinks").innerHTML = pinnedList();
    }
  }
  if (kind === "url" && safeUrl(value)) {
    if (finished) reportVisit(tab, value);
    const changed = tab.url !== value;
    if (!finished && !changed) return;
    tab.url = value;
    const remember = finished && rememberUrl(value);
    if (remember) {
      db.history.unshift({
        url: p.omitQuery ? trimPrivate(value) : value,
        title: tab.title || host(value),
      });
      db.history.length = Math.min(p.historyLimit, db.history.length);
    }
    // A load-complete callback for the current address carries no tab UI change.
    if (changed) updateBar();
    if (finished && side && librarySection === "history") libraryItems(true);
    if (remember && profileSent && (!p.restore || !changed))
      send("visit", db.history[0]);
    else if (remember || (changed && p.restore)) {
      if (remember) persistedHistory = null;
      save();
    }
  }
  if (kind === "blocked") {
    today();
    tab.count += value;
    db.today += value;
    db.total += value;
    reportHit(tab, finished, value);
    if (p.shieldDetails && typeof finished === "string") {
      const hits = tab.hits || [],
        entry = hits.find(([h]) => h === finished);
      tab.hits = [
        [finished, (entry?.[1] || 0) + value],
        ...hits.filter(([h]) => h !== finished),
      ].slice(0, 8);
    }
    blockedFrame();
    if (!privateMode) {
      clearTimeout(statsTimer);
      statsTimer = setTimeout(commitCounters, 300);
    }
  }
  if (current !== tab) return;
  if (kind === "key") shortcut(value);
  if (
    ["link", "foreground", "background", "toggleLink"].includes(kind) &&
    safeUrl(value)
  ) {
    openLink(
      value,
      kind === "link" ||
        kind === "foreground" ||
        (kind === "toggleLink" ? !p.foreground : p.foreground),
    );
  }
  if (kind === "context") {
    const [x, y] = value.split(",").map(Number);
    pop("context", [
      x +
        contentOffset() +
        (pair?.[1] === current
          ? 1 +
            Math.floor(((innerWidth - contentOffset()) * p.splitRatio) / 100)
          : 0),
      y + (toolbarHeight || $("header").offsetHeight),
    ]);
  }
  if (
    kind === "lang" &&
    value &&
    p.prompt &&
    !busy() &&
    value.toLowerCase().split("-")[0] !==
      p.language.toLowerCase().split("-")[0] &&
    here() !== "translate.google.com"
  )
    pop("prompt");
};
send("ready");
