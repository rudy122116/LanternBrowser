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
    assert.equal(await page.locator("#lights button:visible").count(), 0);
    const secret = await browser.newPage({ offline: true });
    await secret.evaluate(() => {
      window.ipc = { postMessage() {} };
    });
    await loadShell(secret);
    assert.equal(await secret.locator("#lights button:visible").count(), 0);
    await secret.evaluate(() =>
      receive(["init", { prefs: {} }, "windows", { private: true }]),
    );
    assert.equal(await secret.locator("#lights").count(), 0);
    await secret.close();
    await page.evaluate(() =>
      receive([
        "init",
        { prefs: { theme: "Safari", liquidGlass: true } },
        "windows",
      ]),
    );
    assert.equal(await page.locator("#lights").count(), 0);
    await page.fill("#url", "fast search");
    await page.waitForFunction(() => msg.some((m) => m[0] === "prepare"));
    assert.deepEqual(
      await page.evaluate(() => msg.filter((m) => m[0] === "prepare")),
      [["prepare", await page.evaluate(() => current.id)]],
    );
    assert(
      await page.evaluate(() => {
        const r = field.getBoundingClientRect();
        return (
          Math.abs(r.x + r.width / 2 - innerWidth / 2) < 1 &&
          getComputedStyle(field).textAlign === "center"
        );
      }),
    );
    const dropped = await page.evaluate(() => {
      const previous = current;
      const start = msg.length;
      add();
      selectTab(current);
      const released = msg
        .slice(start)
        .filter(([kind, id]) => kind === "drop" && id === previous.id);
      closeTab(current);
      return released.length;
    });
    assert.equal(
      dropped,
      1,
      "switching away must release an unused first-search view",
    );
    await page.fill("#url", "");
    await page.evaluate(() => field.blur());
    const bookmark = "#right [data-act=bookmark]";
    for (const mode of [
      "Lantern",
      "Studio",
      "Sprint",
      "Vista",
      "Still",
      "Orbit",
    ]) {
      await page.evaluate((m) => {
        p.safariHome = false;
        setDesign(m);
        draw();
      }, mode);
      assert.equal(
        await page.locator("#start .shortcuts,#start .dock").count(),
        0,
      );
    }
    await page.click(bookmark);
    assert(await page.isVisible("aside"));
    await page.click(bookmark);
    assert(!(await page.isVisible("aside")));
    await page.click("#right [data-act=menu]");
    assert.deepEqual(
      await page
        .locator("#pop button")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.act)),
      ["new", "privateWindow", "profiles", "sidebar", "transfers"],
    );
    await page.keyboard.press("Escape");
    await page.click(bookmark);
    await page.click("aside [data-act=settings]");
    assert(await page.isVisible("#settings"));
    await page.keyboard.press("Escape");
    if (await page.isVisible("aside")) await page.click(bookmark);
    await page.evaluate(() => {
      go("https://example.org/page");
    });
    await page.click(bookmark);
    await page.click("aside [data-act=saveFavorite]");
    assert(
      await page.evaluate(() =>
        db.bookmarks.some((x) => x.url === current.url),
      ),
    );
    await page.click(bookmark);
    assert(!(await page.isVisible("aside")));
    await page.keyboard.press("Control+d");
    assert(
      await page.evaluate(
        () => !db.bookmarks.some((x) => x.url === current.url),
      ),
    );
    await page.evaluate(() => {
      act("start");
      p.theme = "Safari";
      p.safariHome = true;
      theme();
      draw();
    });

    for (const mode of ["Compact", "Separate", "Vertical"]) {
      await page.evaluate((mode) => {
        p.tabs = mode;
        theme();
        draw();
      }, mode);
      for (const width of [820, 870, 871, 950, 1020, 1021, 1180, 1512, 1920]) {
        await page.setViewportSize({ width, height: 790 });
        const [a, b, c, d, e] = await page.evaluate(() => {
          const box = (s) => $(s).getBoundingClientRect();
          return [
            box("#address").right,
            box("#right button").left,
            box("#right button:last-child").right,
            box("#caption").bottom <= box("#right").top
              ? innerWidth
              : box("#caption").left,
            box("#address").left,
          ];
        });
        assert(
          a <= b && c <= d && Math.abs(a + e - width) <= 1,
          JSON.stringify([mode, width, a, b, c, d, e]),
        );
        if (
          process.env.PREVIEW &&
          mode === "Compact" &&
          [820, 1180].includes(width)
        )
          await page.screenshot({
            path: "../top" + width + ".png",
            clip: { x: 0, y: 0, width, height: 100 },
          });
      }
    }
    await page.evaluate(() => {
      p.tabs = "Separate";
      theme();
      draw();
      receive(["maximized", true]);
    });
    assert.equal(
      await page.locator("#caption [data-act=max]").getAttribute("title"),
      "Restore",
    );
    await page.click("#caption [data-act=max]");
    assert(await page.evaluate(() => msg.some((m) => m[0] === "max")));
    await page.evaluate(() => settings(0));
    for (const code of await page.evaluate(() =>
      Object.keys(locales).filter((k) => k !== "auto"),
    )) {
      await page.selectOption('[data-pref="uiLanguage"]', code);
      assert.equal(await page.locator("html").getAttribute("lang"), code);
      assert.deepEqual(
        await page.evaluate(() => {
          if (document.documentElement.lang === "en") return [];
          return groups
            .flat()
            .filter((r) => !localeMap.has(r[1]) || !tr(r[1]))
            .map((r) => r[1]);
        }),
        [],
        code,
      );
      assert(
        await page.evaluate(() =>
          weekday
            .resolvedOptions()
            .locale.startsWith(document.documentElement.lang),
        ),
      );
      if (process.env.PREVIEW && code === "pl")
        await page.screenshot({ path: "../lang15.png" });
      assert.equal(
        await page.evaluate(
          () => msg.filter((m) => m[0] === "save").at(-1)[1].prefs.uiLanguage,
        ),
        code,
      );
    }
    await page.selectOption('[data-pref="uiLanguage"]', "pl");
    console.log(
      "Language options",
      await page.evaluate(() => [
        Object.keys(locales).length - 1,
        Object.keys(languages).length,
      ]),
    );
    assert(await page.isVisible('[aria-label="Przywróć poprzednią sesję"]'));
    await page.fill("#search", "motywy");
    assert(await page.isVisible('[data-pref="theme"]'));
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) openLink("https://example.org/" + i, false);
    });
    await page.waitForFunction(() => tabs.filter((t) => t.warmed).length === 2);
    await page.waitForTimeout(430);
    assert.deepEqual(
      await page.evaluate(() => [
        tabs.filter((t) => t.warmed).length,
        tabs.filter((t) => t.sleep).length,
      ]),
      [2, 2],
    );
    assert(
      await page.evaluate(() => {
        const t = tabs.find((t) => t.warmed);
        selectTab(t);
        return msg.filter((m) => m[0] === "open" && m[1] === t.id).length === 1;
      }),
    );
    await page.evaluate(() => {
      p.warmLimit = 0;
      openLink("https://example.org/cold", false);
    });
    await page.waitForTimeout(500);
    assert(
      await page.evaluate(
        () => tabs.find((t) => t.url.endsWith("/cold")).sleep,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Windows controls, locale changes and bounded tab preparation passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
