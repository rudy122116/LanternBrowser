// Exercise the actual embedded assets. All external connections are disabled.
const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const file = (name) => fs.readFileSync("ui/" + name, "utf8");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1180, height: 790 },
    });
    await page.context().setOffline(true);
    const errors = [];
    page.on("pageerror", (err) => {
      console.error(err.message);
      errors.push(err.message);
    });
    page.setDefaultTimeout(4000);
    await page.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    const loadShell = async (target) =>
      target.setContent(
        file("index.html")
          .replace("/*STYLE*/", () => file("style.css"))
          .replace("/*CATALOG*/", () => file("catalog.js"))
          .replace("/*MODEL*/", () => file("model.js"))
          .replace("/*HOME*/", () => file("home.js"))
          .replace("__HAVEN__", () =>
            fs.readFileSync("ui/art/Haven-small.jpg").toString("base64"),
          )
          .replace("/*RUNTIME*/", () => file("runtime.js"))
          .replace("/*COAST*/", () => file("coast.js"))
          .replace(
            "/*SHELL*/",
            () => file("tabSearch.js") + "\n" + file("shell.js"),
          )
          .replace(
            "__ICON__",
            "data:image/png;base64," +
              fs.readFileSync("src-tauri/icons/brand.png").toString("base64"),
          )
          .replace(
            "script-src 'unsafe-inline'",
            "script-src 'nonce-bGFudGVybg=='",
          )
          .replaceAll("<script>", '<script nonce="bGFudGVybg==">'),
      );
    await loadShell(page);
    const lab = await browser.newPage({
      viewport: { width: 1280, height: 840 },
    });
    await lab.context().setOffline(true);
    lab.setDefaultTimeout(4000);
    lab.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await lab.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(lab);
    const art =
      "data:image/webp;base64," +
      fs.readFileSync("ui/art/Haven.webp").toString("base64");
    await lab.evaluate((art) => {
      receive([
        "init",
        { prefs: { wall: "Haven", dim: 26, theme: "Midnight" } },
        "windows",
      ]);
      receive(["art", art]);
    }, art);
    await lab.setViewportSize({ width: 1920, height: 1080 });
    for (const mode of ["Separate", "Compact"]) {
      for (const name of [
        "Lantern",
        "Studio",
        "Sprint",
        "Vista",
        "Still",
        "Orbit",
      ]) {
        await lab.evaluate(
          ([name, mode]) => {
            p.tabs = mode;
            setDesign(name);
            draw();
          },
          [name, mode],
        );
        await lab.waitForTimeout(170);
        assert(
          await lab.evaluate(() =>
            ["#address", "#url", "#start", ".homesearch", "#homeSearch"].every(
              (sel) => {
                const box = $(sel).getBoundingClientRect();
                return Math.abs(box.x + box.width / 2 - innerWidth / 2) <= 1;
              },
            ),
          ),
          name + " " + mode,
        );
      }
    }
    await lab.evaluate(() => {
      p.tabs = "Separate";
      setDesign("Lantern");
      draw();
    });
    for (const pick of ["L", "C", "R", "A"]) {
      await lab.selectOption('#start [data-place-key="Tasks"]', pick);
      assert.equal(
        await lab.evaluate(
          () => validPrefs(p).widgetPositions[cardKeys.indexOf("Tasks")],
        ),
        pick,
      );
      if (pick !== "A")
        assert.equal(
          await lab.evaluate(() => {
            const r = $("#taskText").closest(".widget").getBoundingClientRect();
            return Math.sign(Math.round(r.x + r.width / 2 - innerWidth / 2));
          }),
          { L: -1, C: 0, R: 1 }[pick],
        );
    }
    await lab.setViewportSize({ width: 1280, height: 840 });
    await lab.fill("#taskText", "Finish the draft");
    await lab.keyboard.press("Enter");
    await lab.fill("#taskText", "Review sketches");
    await lab.click("[data-act=taskAdd]");
    assert.equal(await lab.locator("[data-task]").count(), 2);
    await lab.check("[data-task='0']");
    assert(await lab.evaluate(() => db.tasks[0].done));
    assert.deepEqual(
      await lab.evaluate(() =>
        ["(2+3)*4", "-2*3+9", "1/0", "12%*50", "window.close()"].map(calculate),
      ),
      ["20", "3", "", "6", ""],
    );
    assert(
      await lab.evaluate(
        () =>
          localName("127.0.0.1") &&
          localName("printer.local") &&
          localName("[::1]") &&
          !localName("www.example.com"),
      ),
    );
    await lab.click("#gallery");
    assert.equal(await lab.locator("#pop [data-design]").count(), 6);
    if (process.env.PREVIEW)
      await lab.screenshot({ path: "../DesignPicker.png" });
    await lab.click('#pop [data-design="Sprint"]');
    assert.equal(await lab.evaluate(() => p.homeStyle), "Sprint");
    for (const [layoutName, wallName] of Object.entries({
      Lantern: "Haven",
      Orbit: "Bloom",
      Sprint: "Voltage",
      Vista: "Haven",
      Studio: "Grove",
      Still: "Haven",
    })) {
      await lab.evaluate(
        ([name, wallKey]) => {
          p.wall = wallKey;
          setDesign(name);
          setBundle(name === "Studio" ? "Work" : "Balanced");
          p.tasks = true;
          start();
        },
        [layoutName, wallName],
      );
      await lab.mouse.move(1100, 65);
      await lab.waitForTimeout(230);
      assert.equal(
        await lab.evaluate(() => document.documentElement.dataset.home),
        layoutName,
      );
      if (process.env.PREVIEW)
        await lab.screenshot({ path: "../Home-" + layoutName + ".png" });
      await lab.setViewportSize({ width: 820, height: 560 });
      await lab.evaluate(() => act("toggleRail"));
      await lab.waitForTimeout(80);
      assert(
        await lab.evaluate(
          () =>
            document.querySelector("main").scrollWidth <=
            document.querySelector("main").clientWidth + 1,
        ),
        layoutName + " overflow",
      );
      await lab.evaluate(() => act("toggleRail"));
      await lab.setViewportSize({ width: 1280, height: 840 });
    }
    await lab.click("[data-act=expandHome]");
    assert(await lab.isVisible("#taskText"));
    await lab.evaluate(() => {
      setDesign("Studio");
      setBundle("Work");
    });
    await lab.fill("#expr", "(48+12)/4");
    assert.equal(await lab.innerText("#answer"), "15");
    await lab.fill("#quantity", "10");
    await lab.selectOption("#unitMode", "°C → °F");
    assert.equal(await lab.innerText("#converted"), "50");
    await lab.click("[data-act=nextMonth]");
    assert.equal(await lab.evaluate(() => monthDelta), 1);
    await lab.click("[data-act=thisMonth]");
    assert.equal(await lab.evaluate(() => monthDelta), 0);
    await lab.evaluate(() => {
      setBundle("Everyday");
      receive(["blocked", current.id, 9, "ads.example"]);
    });
    await lab.waitForFunction(
      () => document.querySelector("#week strong")?.textContent === "9",
    );
    await lab.fill('[aria-label="Event name"]', "Project day");
    await lab.fill('[aria-label="Event date"]', "2030-07-12");
    await lab.click("#eventForm button");
    assert.match(await lab.innerText("#eventLeft"), /Project day/);
    await lab.click("#shield");
    assert.match(await lab.innerText("#hostLog"), /ads.example/);
    await lab.click('#pop [data-act="lab"]');
    await lab.fill("#probeUrl", "ads.example");
    await lab.click("#probe button");
    assert(
      await lab.evaluate(
        () =>
          msg.some(
            (m) => m[0] === "inspect" && m[1] === "https://ads.example/",
          ) && !msg.some((m) => m[0] === "open"),
      ),
    );
    await lab.evaluate(() =>
      receive(["inspection", "Domain block", "ads.example"]),
    );
    assert.match(await lab.innerText("#probeResult"), /Domain block/);
    if (process.env.PREVIEW) await lab.screenshot({ path: "../FilterLab.png" });
    await lab.click('[data-cat="18"]');
    if (process.env.PREVIEW)
      await lab.screenshot({ path: "../WidgetEditor.png" });
    await lab.click('[data-lower="Tasks"]');
    assert.equal(await lab.evaluate(() => cardSequence()[0]), "World");
    await lab.click('[data-bundle="Work"]');
    await lab.keyboard.press("Escape");
    assert(await lab.isVisible("#taskText"));
    assert(
      await lab.evaluate(
        () => db.tasks[0].text === "Finish the draft" && db.tasks[0].done,
      ),
    );
    await lab.fill("#taskText", "Draft text");
    await lab.evaluate(() => {
      pop("menu");
      dismiss();
    });
    assert.equal(await lab.inputValue("#taskText"), "Draft text");
    await lab.evaluate(() => settings(15));
    if (process.env.PREVIEW)
      await lab.screenshot({ path: "../LayoutStudio.png" });
    await lab.fill("#setupForm input", "Work morning");
    await lab.click("#setupForm button");
    assert(
      await lab.evaluate(
        () => db.setups.length === 1 && !("block" in db.setups[0].values),
      ),
    );
    await lab.click('#rows [data-design="Orbit"]');
    await lab.click("[data-use-setup]");
    assert.equal(await lab.evaluate(() => p.homeStyle), "Studio");
    assert(
      await lab.evaluate(() => {
        const previous = p.wall;
        const all = Object.keys(staticArt).every((name) => {
          p.wall = name;
          paintWall();
          return (
            document.documentElement.dataset.art === name &&
            $("#sky").style.backgroundImage !== ""
          );
        });
        p.rotateArt = "Hourly";
        paintWall();
        const hourly = Object.hasOwn(staticArt, effectiveWall());
        p.rotateArt = "Daily";
        paintWall();
        const daily = Object.hasOwn(staticArt, effectiveWall());
        p.rotateArt = "Fixed";
        p.wall = previous;
        paintWall();
        return hourly && daily && all && Object.keys(staticArt).length === 15;
      }),
    );
    await lab.evaluate(() => {
      db.history = [{ title: "Visit", url: "https://site.test/" }];
      settings(2);
    });
    await lab.click('[data-erase="history"]');
    assert.equal(await lab.evaluate(() => db.history.length), 1);
    await lab.click('[data-erase="history"]');
    assert.deepEqual(
      await lab.evaluate(() => [db.history.length, db.today, db.tasks.length]),
      [0, 9, 2],
    );
    await lab.click('[data-erase="counters"]');
    await lab.click('[data-erase="counters"]');
    assert.deepEqual(
      await lab.evaluate(() => [
        db.total,
        current.count,
        current.hits,
        db.tasks.length,
      ]),
      [0, 0, undefined, 2],
    );
    await lab.keyboard.press("Escape");
    await lab.evaluate(() => {
      go("https://blocked.example/");
      receive(["refused", current.id, "", "https://blocked.example/"]);
    });
    assert(await lab.isVisible("#start"));
    await lab.evaluate(() => {
      go("https://blocked.example/");
      receive([
        "refused",
        current.id,
        "https://original.example/",
        "https://blocked.example/",
      ]);
    });
    assert.equal(await lab.inputValue("#url"), "original.example");
    await lab.evaluate(() => {
      go("https://second.example/");
      receive([
        "refused",
        current.id,
        "https://original.example/",
        "https://blocked.example/",
      ]);
    });
    assert.equal(await lab.inputValue("#url"), "second.example");
    await lab.click('#right [data-act="transfers"]');
    assert(await lab.isVisible("#transferEmpty"));
    assert(
      await lab.evaluate(() => {
        const last = msg.filter((e) => e[0] === "show").at(-1);
        return (
          $("#backdrop").hidden &&
          last[1] === current.id &&
          last[1] !== 0 &&
          last[7] === 0 &&
          $("#pop").offsetHeight < 260 &&
          $("#pop").offsetWidth <= 380
        );
      }),
    );
    await lab.evaluate(() => {
      updateTransfers(
        [
          [1, "sample.zip", "Downloading", 1000000, 6000000],
          [2, "<img src=x>", "Downloading", 0, -1],
        ],
        1000,
      );
      updateTransfers(
        [
          [1, "sample.zip", "Downloading", 2000000, 6000000],
          [2, "<img src=x>", "Downloading", 20000, -1],
        ],
        1500,
      );
    });
    const firstJob = lab.locator("#transferList [data-job='1']");
    assert.match(await firstJob.innerText(), /2 MB of 6 MB · 33%/);
    assert.match(await firstJob.innerText(), /2 MB\/s · 2 s left/);
    assert.equal(
      await firstJob.locator("progress").getAttribute("value"),
      "33",
    );
    assert.equal(await lab.locator("#transferList img").count(), 0);
    assert.match(await lab.innerText("#transferList"), /Time unknown/);
    assert(await lab.isDisabled("#clearTransfers"));
    await firstJob.locator("button").click();
    assert(
      await lab.evaluate(() =>
        msg.some((m) => m[0] === "cancelTransfer" && m[1] === 1),
      ),
    );
    await lab.evaluate(() =>
      receive([
        "transfers",
        [[1, "sample.zip", "Cancelled", 2000000, 6000000]],
      ]),
    );
    await lab.click("#clearTransfers");
    assert.equal(await lab.locator("#transferList section").count(), 1);
    await lab.evaluate(() =>
      receive(["transfers", [[2, "data.zip", "Complete", 50000, -1]]]),
    );
    assert.match(await lab.innerText("#transferList"), /Complete · 50 KB/);
    await lab.click("#transferList .fileActions button:first-child");
    assert.deepEqual(await lab.evaluate(() => msg.at(-1)), ["openFile", 2]);
    await lab.click("#transferList .fileActions button:last-child");
    assert.deepEqual(await lab.evaluate(() => msg.at(-1)), ["showFolder", 2]);
    await lab.evaluate(() =>
      receive(["transfers", [[3, "setup.exe", "Complete", 1234, 1234]]]),
    );
    assert.equal(
      await lab.locator('[data-job="3"] .fileActions button').count(),
      1,
    );
    await lab.click("#clearTransfers");
    await lab.keyboard.press("Escape");
    await lab.keyboard.press("Control+j");
    assert(await lab.isVisible("#transferEmpty"));
    await lab.keyboard.press("Escape");
    await lab.close();
    const coast = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });
    coast.setDefaultTimeout(4000);
    await coast.context().setOffline(true);
    coast.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await coast.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(coast);
    await coast.evaluate(() => {
      receive(["init", {}, "windows", { hasLocal: true }]);
      settings(13);
    });
    await coast.click('[data-act="safariTheme"]');
    await coast.waitForTimeout(240);
    assert.deepEqual(
      await coast.evaluate(() => [
        p.theme,
        document.querySelectorAll(".coastTile").length,
        msg.filter((m) => m[0] === "present").length,
        document.querySelector("#tabs").offsetHeight,
      ]),
      ["Safari", 12, 1, 0],
    );
    assert.equal(await coast.locator("#coastStats .coastStat").count(), 3);
    await coast.evaluate(() => {
      recentlyClosed = initial.map((b) => ({ ...b }));
      reportHit({ url: "https://example.com/" }, "ads.example", 7);
      start();
    });
    if (process.env.PREVIEW)
      await coast.screenshot({ path: "../Safari11.png" });
    await coast.click("#gallery");
    await coast.click('[data-cat="20"]');
    await coast.click('[data-pref="liquidGlass"]');
    assert.equal(
      await coast.evaluate(() =>
        document.documentElement.classList.contains("liquid"),
      ),
      true,
    );
    await coast.waitForTimeout(220);
    if (process.env.PREVIEW)
      await coast.screenshot({ path: "../Display11.png" });
    // Wait for the preview triggered by the setting to finish before
    // measuring an independent burst, even on a busy compositor.
    const waitForStillPreview = () =>
      coast.waitForFunction(
        () =>
          !document
            .querySelector(".glassSample")
            .getAnimations({ subtree: true }).length,
      );
    await waitForStillPreview();
    await coast.evaluate(() => glassMotion.reset());
    const press = () =>
      coast.evaluate(() => {
        const sample = document.querySelector(".glassSample");
        for (let i = 0; i < 20; i++)
          sample.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }),
          );
        return [
          sample.getAnimations().length,
          sample.querySelector("strong").getAnimations().length,
        ];
      });
    assert.deepEqual(await press(), [1, 2]);
    await waitForStillPreview();
    assert.equal(
      await coast.evaluate(
        () =>
          document
            .querySelector(".glassSample")
            .getAnimations({ subtree: true }).length,
      ),
      0,
    );
    await coast.emulateMedia({ reducedMotion: "reduce" });
    assert.deepEqual(await press(), [0, 0]);
    await coast.emulateMedia({ reducedMotion: "no-preference" });
    await coast.evaluate(() => {
      p.glassType = false;
      theme();
    });
    assert.deepEqual(await press(), [1, 0]);
    await coast.evaluate(() => {
      p.glassType = true;
      glassMotion.reset();
      theme();
    });
    await coast.click('[data-pref="reduceGlass"]');
    assert.equal(
      await coast.evaluate(
        () => getComputedStyle(document.querySelector("header")).backdropFilter,
      ),
      "none",
    );
    await coast.click('[data-pref="reduceGlass"]');
    await coast.click('[data-cat="13"]');
    await coast.click('[data-pref="safariWallpaper"]');
    await coast.evaluate((pic) => {
      p.wall = "Haven";
      receive(["art", pic]);
      theme();
      dismiss();
    }, art);
    await coast.waitForTimeout(200);
    if (process.env.PREVIEW)
      await coast.screenshot({ path: "../Liquid11.png" });
    for (const width of [1920, 1280, 1024, 820]) {
      await coast.setViewportSize({ width, height: 800 });
      const [address, overflow, headerOver] = await coast.evaluate(() => {
        const rect = document.querySelector("#address").getBoundingClientRect();
        const main = document.querySelector("main"),
          bar = document.querySelector("#bar");
        return [
          rect.left + rect.width / 2,
          main.scrollWidth - main.clientWidth,
          bar.scrollWidth - bar.clientWidth,
        ];
      });
      assert.ok(
        Math.abs(address - width / 2) < 1 && overflow <= 1 && headerOver <= 1,
        JSON.stringify({ width, address, overflow, headerOver }),
      );
    }
    assert.deepEqual(
      await coast.evaluate((pic) => {
        const lazy = msg.filter((m) => m[0] === "localArt").length;
        wall("Local");
        paintWall();
        const requests = msg.filter((m) => m[0] === "localArt").length;
        receive(["localArt", pic]);
        save();
        return [
          lazy,
          requests,
          db.image === pic,
          !Object.hasOwn(msg.filter((m) => m[0] === "save").at(-1)[1], "image"),
        ];
      }, art),
      [0, 1, true, true],
    );
    await coast.click('[data-act="clearClosed"]');
    assert.equal(await coast.locator(".closedPills button").count(), 0);
    await coast.locator(".coastTile").first().click({ button: "middle" });
    assert.equal(await coast.evaluate(() => tabs[1].sleep), true);
    assert.deepEqual(
      await coast.evaluate(() => {
        const sample = Array.from({ length: 9 }, (_, i) =>
          add("https://s" + i + ".example.org/"),
        );
        for (const t of sample) {
          receive(["guard", t.id, "safe"]);
          t.last = Date.now() - 190000;
        }
        receive(["guard", sample[0].id, "edit"]);
        receive(["guard", sample[1].id, "play"]);
        sample[2].pinned = true;
        p.keepAwake = "s3.example.org";
        p.tabBudget = 2;
        draw();
        const count = unloadIdle();
        return [count, ...sample.map((t) => t.sleep)];
      }),
      [4, false, false, false, false, true, true, true, true, false],
    );
    assert.deepEqual(
      await coast.evaluate(() => {
        settings(7);
        act("leanPreset");
        return [p.tabBudget, p.lazyRestore, p.deferBackground, p.fastText];
      }),
      [4, true, true, true],
    );
    await coast.evaluate(() => {
      dismiss();
      save();
      msg.length = 0;
      receive(["url", current.id, current.url, true]);
      receive(["blockBatch", [[current.id, 2, "blocked.example"]]]);
    });
    await coast.waitForFunction(() => msg.some((m) => m[0] === "counters"));
    assert.deepEqual(
      await coast.evaluate(() => [
        msg.filter((m) => m[0] === "save").length,
        msg.find((m) => m[0] === "visit")[1].url,
        msg.find((m) => m[0] === "counters")[1].total,
      ]),
      [0, "https://s8.example.org/", 2],
    );
    await coast.evaluate(() => {
      p.block = false;
      p.cosmetic = false;
      p.allow = here();
      pop("shield");
    });
    await coast.click('[data-act="repairBlock"]');
    assert.deepEqual(
      await coast.evaluate(() => [p.block, p.cosmetic, p.allow]),
      [true, true, ""],
    );
    await coast.evaluate(() => settings(2));
    await coast.selectOption('[data-pref="fingerprint"]', "Strict");
    assert.equal(
      await coast.evaluate(
        () => msg.filter((m) => m[0] === "save").at(-1)[1].prefs.fingerprint,
      ),
      "Strict",
    );
    await coast.keyboard.press("Escape");
    await coast.keyboard.press("Control+Shift+n");
    assert(
      await coast.evaluate(() => msg.some((m) => m[0] === "privateWindow")),
    );
    await coast.close();
    const secret = await browser.newPage({
      viewport: { width: 1180, height: 790 },
    });
    await secret.context().setOffline(true);
    secret.setDefaultTimeout(4500);
    secret.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await secret.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(secret);
    await secret.evaluate(() =>
      receive([
        "init",
        {
          prefs: { theme: "Safari", remember: true, restore: true },
          session: ["https://example.net/"],
          history: [{ url: "https://example.net/" }],
        },
        "macos",
        { private: true },
      ]),
    );
    assert(await secret.isVisible("#privateBar"));
    assert(await secret.isVisible(".privateIntro"));
    await secret.fill("#homeSearch", "example.org");
    await secret.press("#homeSearch", "Enter");
    assert.deepEqual(
      await secret.evaluate(() => {
        receive(["url", current.id, current.url, true]);
        save();
        return [
          tabs.length,
          current.url.includes("example.org"),
          p.restore,
          p.remember,
          db.history.length,
          msg.filter((m) =>
            ["save", "visit", "selected", "wallpaper", "counters"].includes(
              m[0],
            ),
          ),
        ];
      }),
      [1, true, false, false, 0, []],
    );
    await secret.keyboard.press("Control+w");
    assert(await secret.isVisible(".privateIntro"));
    await secret.evaluate(() => settings(0));
    assert(await secret.isVisible('[data-pref="macFullscreen"]'));
    await secret.close();

    const desk = await browser.newPage({
      viewport: { width: 1280, height: 820 },
    });
    await desk.context().setOffline(true);
    desk.setDefaultTimeout(4500);
    desk.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await desk.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(desk);
    await desk.evaluate(() => {
      receive([
        "init",
        {
          prefs: {
            tabs: "Vertical",
            restore: true,
            theme: "Midnight",
            lazyRestore: false,
          },
          session: [
            "https://github.com/",
            "https://developer.mozilla.org/",
            "https://www.wikipedia.org/",
            "https://github.com/",
            "https://rust-lang.org/",
            "",
          ],
          selected: 5,
          pinCount: 1,
          reading: [{ title: "Rust", url: "https://rust-lang.org/" }],
          history: [{ title: "GitHub", url: "https://github.com/" }],
        },
        "windows",
      ]);
      ["GitHub", "MDN Web Docs", "Wikipedia", "GitHub", "Rust"].forEach(
        (name, i) => receive(["title", i + 1, name]),
      );
    });
    assert.equal(await desk.locator("#stack .tab").count(), 6);
    assert.equal(await desk.locator("#stack .pinned").count(), 1);
    await desk.click('#stack [data-tab="2"]', { button: "right" });
    await desk.click('[data-act="pinTarget"]');
    assert.equal(await desk.evaluate(() => db.pinCount), 2);
    await desk.click('#stack [data-tab="1"]', { button: "middle" });
    assert.equal(await desk.locator("#stack .tab").count(), 6);
    await desk.mouse.move(640, 57);
    await desk.evaluate(() => {
      clearTimeout(toastTimer);
      document.querySelector("#toast").hidden = true;
    });
    if (process.env.PREVIEW) {
      await desk.waitForTimeout(300);
      await desk.screenshot({ path: "../rail7.png" });
    }
    await desk.setViewportSize({ width: 820, height: 560 });
    assert(
      await desk.evaluate(() => {
        const main = document.querySelector("main");
        return (
          main.clientWidth >= 590 && main.scrollWidth <= main.clientWidth + 1
        );
      }),
    );
    await desk.setViewportSize({ width: 1280, height: 820 });
    await desk.fill("#railFind", "wikipedia");
    assert.equal(await desk.locator("#stack .tab:visible").count(), 1);
    await desk.keyboard.press("Enter");
    assert.deepEqual(
      await desk.evaluate(() => [
        current.id,
        msg.filter((m) => m[0] === "show").at(-1)[2],
      ]),
      [3, 224],
    );
    await desk.click("#railBottom [data-act=cleanup]");
    assert.equal(await desk.locator("#reviewList input").count(), 1);
    assert(await desk.isDisabled("#reviewClose"));
    await desk.evaluate(() =>
      receive(["url", 4, "https://changed.example/", false]),
    );
    await desk.click("#reviewSelect");
    await desk.click("#reviewClose");
    assert.equal(await desk.evaluate(() => tabs.length), 6);
    await desk.keyboard.press("Escape");
    await desk.evaluate(() =>
      receive(["url", 4, "https://github.com/", false]),
    );
    await desk.click("#railBottom [data-act=cleanup]");
    await desk.click("#reviewSelect");
    await desk.click("#reviewClose");
    assert.deepEqual(
      await desk.evaluate(() => tabs.map((t) => t.id)),
      [1, 2, 3, 5, 6],
    );
    await desk.click("#railBottom [data-act=cleanup]");
    await desk.click("#reviewList label");
    await desk.click("#reviewSleep");
    assert.deepEqual(
      await desk.evaluate(() => tabs.filter((t) => t.sleep).map((t) => t.id)),
      [5],
    );
    await desk.click("#left [data-act=sidebar]");
    await desk.click('[data-section="history"]');
    await desk.fill("#libSearch", "github");
    assert.equal(await desk.locator("#libResults [data-list]").count(), 1);
    await desk.hover(".libRow");
    await desk.click("[data-lib-remove]");
    assert.equal(await desk.evaluate(() => db.history.length), 0);
    await desk.click("aside [data-act=sidebar]");
    assert(await desk.isVisible("#tabRail"));
    await desk.dragAndDrop('#stack [data-tab="5"]', '#stack [data-tab="3"]');
    assert.deepEqual(
      await desk.evaluate(() => tabs.map((t) => t.id)),
      [1, 2, 5, 3, 6],
    );
    await desk.click("#railBottom [data-act=toggleRail]");
    assert(await desk.isVisible("#tabs"));
    assert.equal(
      await desk.evaluate(() => msg.filter((m) => m[0] === "show").at(-1)[2]),
      0,
    );
    await desk.evaluate(() => {
      p.sleepTabs = true;
      unloadIdle(Date.now() + 36000000);
    });
    assert(
      await desk.evaluate(() =>
        tabs.slice(0, 2).every((t) => t.pinned && !t.sleep),
      ),
    );
    assert(
      await desk.evaluate(() => {
        p.restore = false;
        save();
        return db.pinCount === 0 && db.session.length === 0;
      }),
    );
    await desk.close();

    const restored = await browser.newPage();
    await restored.context().setOffline(true);
    await restored.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(restored);
    const resultRestore = await restored.evaluate(() => {
      receive([
        "init",
        {
          prefs: { restore: true },
          session: Array.from(
            { length: 12 },
            (_, i) => "https://site" + i + ".example/",
          ),
          selected: 7,
        },
        "windows",
      ]);
      return [
        msg.filter((m) => m[0] === "open").length,
        current.url,
        tabs.filter((t) => t.sleep).length,
      ];
    });
    assert.deepEqual(resultRestore, [1, "https://site7.example/", 11]);
    // A title change must retain every button and keep the active tab stable.
    assert(
      await restored.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll("[data-slot]"));
        for (let i = 0; i < 100; i++)
          receive(["title", current.id, "Update " + i]);
        return (
          nodes.length === 12 &&
          nodes.every(
            (el, i) => document.querySelectorAll("[data-slot]")[i] === el,
          ) &&
          document.querySelector(".current .clip").textContent === "Update 99"
        );
      }),
    );
    assert(
      await restored.evaluate(() => {
        p.restore = false;
        db.history = [{ url: "https://site7.example/" }];
        msg.length = 0;
        receive(["cleared"]);
        const write = msg.find((m) => m[0] === "save");
        return (
          write &&
          write[1].history.length === 0 &&
          write[1].session.length === 0 &&
          tabs.length === 1
        );
      }),
    );
    await restored.close();
    await page.evaluate(() =>
      receive([
        "init",
        { prefs: { theme: "Dark" } },
        "windows",
        { version: "3.6.0", engine: "test engine" },
      ]),
    );
    assert.equal(await page.locator(".tile").count(), 8);
    if (process.env.PREVIEW) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: "../graphite.png" });
    }
    const multi = await browser.newPage({
      viewport: { width: 1180, height: 790 },
    });
    multi.setDefaultTimeout(2800);
    multi.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await multi.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await loadShell(multi);
    await multi.evaluate(() => receive(["init", {}, "windows"]));
    await multi.click('[data-fav="0"]', { button: "middle" });
    await multi.click('[data-fav="2"]', { modifiers: ["Control"] });
    assert.deepEqual(
      await multi.evaluate(() => [
        tabs.length,
        current.id,
        msg.filter((m) => m[0] === "open").length,
      ]),
      [3, 1, 0],
    );
    await multi.click('#tabs [data-tab="2"]');
    assert.equal(await multi.evaluate(() => current.url), "https://apple.com/");
    await multi.keyboard.press("Control+Tab");
    assert.equal(
      await multi.evaluate(() => current.url),
      "https://github.com/",
    );
    await multi.keyboard.press("Control+1");
    assert.equal(await multi.evaluate(() => current.id), 1);
    await multi.click('#tabs [data-tab="3"]', { button: "middle" });
    assert.equal(await multi.evaluate(() => tabs.length), 2);
    await multi.click('#tabs [data-tab="2"]', { button: "right" });
    await multi.click('#pop [data-act="duplicate"]');
    assert.equal(await multi.evaluate(() => tabs.length), 3);
    await multi.click('#tabs [data-act="new"]');
    await multi.keyboard.press("Control+t");
    assert.equal(await multi.evaluate(() => tabs.length), 5);
    await multi.keyboard.press("Control+Shift+a");
    await multi.fill("#findTab", "apple");
    assert.equal(await multi.locator("#results button:visible").count(), 2);
    assert.equal(await multi.locator("#results button[hidden]").count(), 3);
    await multi.keyboard.press("Escape");
    await multi.click('[data-fav="1"]', { button: "right" });
    await multi.fill("#markFilter", "spotify");
    await multi.click('[data-mark="spotify"]');
    await multi.selectOption("#markStyle", "Outline");
    if (process.env.PREVIEW) {
      await multi.waitForTimeout(300);
      await multi.screenshot({ path: "../fav.png" });
    }
    await multi.click('[data-act="storeFavorite"]');
    assert(await multi.locator('[data-fav="1"] .Outline').count());
    assert.equal(await multi.evaluate(() => db.bookmarks[1].mark), "spotify");
    await multi.evaluate(() => {
      p.foreground = true;
      p.stripTracking = true;
    });
    await multi.click('[data-fav="2"]', { button: "middle" });
    assert.equal(
      await multi.evaluate(() => current.url),
      "https://github.com/",
    );
    await multi.evaluate(() =>
      receive([
        "background",
        current.id,
        "https://www.example.org/?utm_medium=x&item=12",
      ]),
    );
    assert.equal(
      await multi.evaluate(() => current.url),
      "https://www.example.org/?item=12",
    );
    await multi.evaluate(() => {
      p.foreground = false;
      p.deferBackground = true;
      msg.length = 0;
      receive(["background", current.id, "https://deferred.example/"]);
    });
    assert.equal(
      await multi.evaluate(() => msg.filter((m) => m[0] === "open").length),
      0,
    );
    await multi.evaluate(() =>
      selectTab(tabs.find((t) => t.url === "https://deferred.example/")),
    );
    assert.equal(
      await multi.evaluate(() => msg.filter((m) => m[0] === "open").length),
      1,
    );
    await multi.keyboard.press("Control+k");
    await multi.fill("#cmdQuery", "Fjord");
    await multi.keyboard.press("Enter");
    assert.equal(await multi.evaluate(() => effectiveTheme()), "Fjord");
    await multi.evaluate(() => act("themes"));
    await multi.click('[data-palette="Spruce"]');
    await multi.click('[data-pref="schedule"]');
    assert.deepEqual(
      await multi.evaluate(() => [effectiveTheme(8), effectiveTheme(19)]),
      ["Linen", "Fjord"],
    );
    if (process.env.PREVIEW) {
      await multi.waitForTimeout(300);
      await multi.screenshot({ path: "../themes4.png" });
    }
    await multi.keyboard.press("Escape");
    await multi.evaluate(() => act("split"));
    await multi.keyboard.press("Enter");
    assert(
      await multi.evaluate(
        () => pair?.length === 2 && msg.at(-1)[4] === pair[1].id,
      ),
    );
    await multi.evaluate(() => receive(["activate", pair[1].id]));
    assert(await multi.evaluate(() => current === pair[1]));
    await multi.click('[data-act="swap"]');
    assert(await multi.evaluate(() => current === pair[0]));
    await multi.evaluate(() => closeTab(pair[1]));
    assert(await multi.evaluate(() => !pair));
    await multi.evaluate(() => sets());
    await multi.fill("#setForm input", "Research");
    await multi.keyboard.press("Enter");
    assert(await multi.evaluate(() => db.collections[0].name === "Research"));
    await multi.evaluate(() => (msg.length = 0));
    await multi.click("#savedSets button:first-child");
    assert.equal(
      await multi.evaluate(() => msg.filter((m) => m[0] === "open").length),
      1,
    );
    assert.deepEqual(
      await multi.evaluate(() => {
        p.remember = true;
        p.historySkip = "skip.example";
        p.omitQuery = true;
        db.history = [];
        receive(["url", current.id, "https://skip.example/page", true]);
        receive([
          "url",
          current.id,
          "https://ok.example/item?tracking=1#part",
          true,
        ]);
        return db.history.map((item) => item.url);
      }),
      ["https://ok.example/item"],
    );
    await multi.evaluate(() => {
      act("start");
    });
    assert.equal(await multi.locator("[data-restore-set]").count(), 1);
    await multi.click("[data-restore-set]");
    assert(await multi.evaluate(() => !!current.url));
    await multi.close();
    await page.click("#focusAction");
    assert.equal(await page.innerText("#focusAction"), "Pause");
    await page.click('[data-act="focusReset"]');
    assert.equal(await page.innerText("#focusTime"), "25:00");
    await page.click("#gallery");
    await page.click('[data-pref="favorites"]');
    assert.equal(await page.locator(".tile").count(), 0);
    assert.equal(await page.evaluate(() => validPrefs(p).favorites), false);
    await page.click('[data-pref="favorites"]');
    await page.click('[data-wall="Alpine"]');
    assert.equal(await page.evaluate(() => p.wall), "Alpine");
    await page.keyboard.press("Control+,");
    for (let i = 0; i < 21; i++) await page.click('[data-cat="' + i + '"]');
    assert.equal(await page.evaluate(() => groups.flat().length), 212);
    await page.click('[data-cat="17"]');
    assert.equal(await page.evaluate(() => Object.keys(palettes).length), 33);
    await page.click('[data-pref="denyCamera"]');
    assert(
      await page.evaluate(
        () =>
          p.denyCamera &&
          msg.filter((m) => m[0] === "save").at(-1)[1].prefs.denyCamera,
      ),
    );
    await page.click('[data-cat="14"]');
    await page.selectOption('[data-pref="uiFont"]', "Humanist");
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.uiFont),
      "Humanist",
    );
    await page.selectOption('[data-pref="uiFont"]', "Clean");
    await page.click('[data-cat="1"]');
    await page.click('[data-pref="noRemoteArt"]');
    assert(
      await page.evaluate(
        () => !document.querySelector("#sky").style.backgroundImage,
      ),
    );
    await page.click('[data-pref="noRemoteArt"]');
    await page.click('[data-cat="13"]');
    assert.deepEqual(
      await page.evaluate(() => {
        const button = document.querySelector('[data-cat="13"]'),
          rows = document.querySelector("#rows"),
          child = rows.firstElementChild;
        rows.scrollTop = 70;
        const y = rows.scrollTop;
        msg.length = 0;
        for (let i = 0; i < 100; i++) button.click();
        return [
          child === rows.firstElementChild,
          rows.scrollTop === y,
          msg.length,
          rows.getAnimations().length <= 1,
        ];
      }),
      [true, true, 0, true],
    );
    assert(
      await page.evaluate(() => {
        for (let i = 0; i < 40; i++) settings(i % 2);
        return (
          category === 1 &&
          document.querySelector("#rows").getAnimations().length <= 1
        );
      }),
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => settings(2));
    assert.equal(
      await page.evaluate(
        () => document.querySelector("#rows").getAnimations().length,
      ),
      0,
    );
    await page.click('[data-act="clear"]');
    await page.click('#rows [data-act="privacy"]');
    assert(await page.locator('[data-pref="block"]').count());
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.click('[data-cat="8"]');
    assert.match(await page.locator("#rows").innerText(), /Rudy12/);
    assert.equal(
      await page
        .locator(
          '#rows .releaseLinks,#rows [data-act="lab"],#rows [data-act="studio"],#rows [data-act="widgets"]',
        )
        .count(),
      0,
    );
    assert.equal(await page.locator(".settingHeading").count(), 6);
    if (process.env.PREVIEW) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: "../about.png" });
    }
    await page.click('[data-cat="9"]');
    await page.selectOption('[data-pref="tabs"]', "Compact");
    await page.click('[data-cat="13"]');
    await page.selectOption('[data-pref="theme"]', "Dark");
    assert(await page.locator("html.dark").count());
    await page.click('[data-cat="2"]');
    await page.click('[data-pref="block"]');
    await page.fill("#search", "privacy");
    assert(await page.locator('#rows [data-pref="allow"]').count());
    await page.keyboard.press("Escape");
    await page.click('#right [data-act="new"]');
    await page.fill("#url", "rust-lang.org");
    await page.keyboard.press("Enter");
    await page.click("#shield");
    await page.click('[data-pref="pause"]');
    await page.keyboard.press("Escape");
    await page.click('[data-act="translate"]:visible');
    const result = await page.evaluate(() => [
      msg.filter((m) => m[0] == "open"),
      p.allow,
      p.block,
    ]);
    assert.deepEqual(result, [
      [
        ["open", 2, "https://rust-lang.org/"],
        [
          "open",
          3,
          "https://translate.google.com/translate?sl=auto&tl=en&u=https%3A%2F%2Frust-lang.org%2F",
        ],
      ],
      "rust-lang.org",
      false,
    ]);
    await page.click("#compact .current [data-close]");
    assert.equal(await page.evaluate(() => current.id), 2);
    await page.keyboard.press("Control+w");
    assert.equal(await page.evaluate(() => current.url), "");
    await page.fill("#homeSearch", "example.com");
    await page.keyboard.press("Enter");
    await page.click("#compact [data-close]");
    assert(await page.locator("#start").isVisible());
    await page.evaluate(() => {
      p.tabs = "Separate";
      go("https://example.org");
    });
    await page.click("#tabs .current [data-close]");
    assert(await page.locator("#start").isVisible());
    await page.evaluate(() => go("https://example.org/"));
    await page.click('#left [data-act="start"]');
    assert(await page.locator("#start").isVisible());
    await page.fill("#note", "Remember the test");
    await page.evaluate(() => {
      go("https://example.org");
      act("readLater");
      act("start");
    });
    assert.equal(await page.inputValue("#note"), "Remember the test");
    assert.equal(await page.evaluate(() => db.reading.length), 1);
    const slept = await page.evaluate(() => {
      p.sleepTabs = true;
      go("https://example.org");
      const t = current;
      selectTab(add());
      unloadIdle(Date.now() + 3600000);
      const asleep = t.sleep;
      selectTab(t);
      return [asleep, t.sleep];
    });
    assert.deepEqual(slept, [true, false]);
    await page.setContent(
      '<html><head></head><body><a id="open-me" href="https://example.test/hello"><strong>Example</strong></a></body></html>',
    );
    await page.evaluate(() => {
      window.hits = [];
      window.ipc = { postMessage: (s) => hits.push(JSON.parse(s)) };
    });
    await page.evaluate(
      file("content.js")
        .replaceAll("__CHANNEL__", "")
        .replaceAll("__NETWORK_MODE__", "native"),
    );
    await page.click("#open-me strong", { button: "middle" });
    await page.click("#open-me strong", { modifiers: ["Control"] });
    await page.click("#open-me strong", {
      button: "middle",
      modifiers: ["Shift"],
    });
    assert.deepEqual(
      await page.evaluate(() =>
        hits
          .filter((x) => x[1] === "https://example.test/hello")
          .map((x) => x[0]),
      ),
      ["background", "background", "toggleLink"],
    );
    await page.setContent(
      '<html><head></head><body style="background:white;color:black">Light<img id="im"><div class="ad">Ad</div></body></html>',
    );
    await page.evaluate(file("content.js").replaceAll("__CHANNEL__", ""));
    const effects = await page.evaluate(async () => {
      window.__lanternApply({
        dark: true,
        media: true,
        contrast: 75,
        strength: 88,
        block: true,
        cosmetic: true,
        keys: {},
        rules: {
          deny: ["example.test"],
          except: ["trusted.assets.test"],
          paths: { "assets.test": ["/ad/"] },
          css: [".ad"],
        },
      });
      await new Promise(requestAnimationFrame);
      return [
        getComputedStyle(document.body).backgroundColor,
        getComputedStyle(document.querySelector(".ad")).display,
        await fetch("https://example.test/").catch((e) => e.message),
        getComputedStyle(im).filter,
        await fetch("https://cdn.assets.test/ad/unit").catch((e) => e.message),
        await fetch("https://trusted.assets.test/ad/unit").catch(
          (e) => e.message === "Blocked by Lantern",
        ),
      ];
    });
    assert.deepEqual(effects, [
      "rgb(26, 26, 29)",
      "none",
      "Blocked by Lantern",
      "none",
      "Blocked by Lantern",
      false,
    ]);
    assert(
      await page.evaluate(async () => {
        const section = document.createElement("section");
        document.body.append(section);
        section.innerHTML =
          '<p style="background:white;color:black">Dynamic text</p>';
        await new Promise(requestAnimationFrame);
        return (
          section.firstChild.hasAttribute("data-lantern-bg") &&
          section.firstChild.hasAttribute("data-lantern-fg")
        );
      }),
    );
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<article><p id="prose" style="font-family:Georgia">Reading</p></article><input id="edited">',
      );
      window.__lanternApply({
        fastText: true,
        font: "Website",
        keys: {},
        rules: {},
      });
    });
    assert.match(
      await page
        .locator("#prose")
        .evaluate((el) => getComputedStyle(el).fontFamily),
      /system-ui/,
    );
    await page.fill("#edited", "keep local");
    assert(
      await page.evaluate(
        () =>
          hits.some((m) => m[0] === "guard" && m[1] === "edit") &&
          !JSON.stringify(hits).includes("keep local"),
      ),
    );
    await page.evaluate(() =>
      window.__lanternApply({
        fastText: false,
        font: "Website",
        keys: {},
        rules: {},
      }),
    );
    assert.match(
      await page
        .locator("#prose")
        .evaluate((el) => getComputedStyle(el).fontFamily),
      /Georgia/,
    );
    await page.evaluate(() => {
      document.head.replaceChildren();
      const host = document.createElement("div");
      host.className = "ad-slot";
      document.body.appendChild(host);
      window.__lanternApply({
        block: true,
        cosmetic: true,
        keys: {},
        rules: { css: [".ad-slot"] },
      });
    });
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector(".ad-slot")).display === "none",
    );
    await page.evaluate(() =>
      window.__lanternApply({ block: false, keys: {}, rules: { css: [] } }),
    );
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector(".ad-slot")).display !== "none",
    );
    assert.deepEqual(errors, []);
    console.log("Offline shell and content checks passed");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
