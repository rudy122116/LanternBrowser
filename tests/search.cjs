const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright-core");
const html = fs.readFileSync(
  process.env.LANTERN_SHELL || "ui/packed/shell.html",
  "utf8",
);
const panel = fs
  .readFileSync("src-tauri/src/panel.html", "utf8")
  .replace("/*CHROME*/", () => html.split("<style>")[1].split("</style>")[0]);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const errors = [];
    async function tab(doc = html) {
      const page = await browser.newPage({
        offline: true,
        viewport: { width: 1180, height: 790 },
      });
      page.setDefaultTimeout(4000);
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.error(e.stack);
      });
      await page.evaluate(() => {
        window.msg = [];
        window.ipc = {
          postMessage: (s) => msg.push(s === "ready" ? s : JSON.parse(s)),
        };
      });
      await page.setContent(doc);
      return page;
    }
    const page = await tab();
    await page.evaluate(() =>
      receive([
        "init",
        {
          prefs: {
            uiLanguage: "en",
            homeSearch: true,
            wall: "Mist",
            theme: "Safari",
            safariHome: false,
          },
        },
        "windows",
      ]),
    );
    await page.fill("#homeSearch", "git");
    assert.match(await page.innerText("#suggest"), /GitHub/);
    await page.keyboard.press("ArrowDown");
    assert.equal(
      await page.getAttribute("#homeSearch", "aria-activedescendant"),
      "option0",
    );
    await page.keyboard.press("Escape");
    assert(await page.isHidden("#suggest"));
    await page.evaluate(() => settings(11));
    for (const key of ["suggestions", "onlineSuggest", "recentSearches"])
      assert(await page.isVisible('[data-pref="' + key + '"]'));
    await page.uncheck("[data-pref=suggestions]");
    await page.evaluate(() => dismiss());
    await page.fill("#url", "github");
    assert(await page.isHidden("#suggest"));
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => db.searches), []);
    await page.evaluate(() => settings(11));
    for (const k of ["suggestions", "onlineSuggest", "recentSearches"])
      await page.check("[data-pref=" + k + "]");
    await page.evaluate(() => dismiss());
    await page.fill("#url", "rust");
    await page.fill("#url", "rust book");
    await page.waitForFunction(() => msg.some((m) => m[0] === "suggest"));
    const msgs = await page.evaluate(() =>
      msg.filter((m) => m[0] === "suggest"),
    );
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0][2], "rust book");
    await page.evaluate((id) => {
      receive(["suggestions", id - 1, ["outdated"]]);
      receive([
        "suggestions",
        id,
        [
          "rust book online",
          "https://bad.example",
          "<img src=x>",
          "rust book online",
        ],
      ]);
    }, msgs[0][1]);
    assert.equal(await page.locator("#suggest [role=option]").count(), 2);
    assert.doesNotMatch(
      await page.innerText("#suggest"),
      /outdated|bad.example/,
    );
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => db.searches), [
      "rust book online",
    ]);
    await page.fill("#url", "https://example.test/a?token=hidden");
    await page.waitForTimeout(315);
    assert.equal(
      await page.evaluate(() => msg.filter((m) => m[0] === "suggest").length),
      1,
    );
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => db.searches), [
      "rust book online",
    ]);
    // A previous focus can paint a history list for one frame before fill()
    // sends its input event. Only interact with the current panel instance.
    await page.evaluate(() => {
      msg.length = 0;
    });
    await page.focus("#url");
    assert.match(await page.innerText("#suggest"), /rust book online/);
    await page.waitForFunction(() =>
      msg
        .filter((m) => m[0] === "float")
        .at(-1)?.[1]
        .html.includes("data-forget"),
    );
    const recent = await page.evaluate(
      () => msg.filter((m) => m[0] === "float").at(-1)[1],
    );
    const bar = await page.locator("#address").boundingBox();
    assert.equal(recent.y, Math.round(bar.y + bar.height + 5));
    assert.equal(recent.x, Math.round(bar.x));
    assert.equal(recent.w, Math.round(bar.width));
    const child = await tab(panel);
    async function paint(data) {
      await child.setViewportSize({ width: data.w, height: data.h });
      await child.evaluate((d) => window.paint(d), data);
    }
    await paint(recent);
    await child.click("#suggest [data-forget]");
    const click = await child.evaluate(() => msg.at(-1));
    assert.deepEqual(click, [recent.id, 1]);
    await page.evaluate((click) => receive(["panelAction", ...click]), click);
    assert.deepEqual(await page.evaluate(() => db.searches), []);
    await page.click('#bar [data-act="transfers"]');
    await page.waitForFunction(
      () => msg.filter((m) => m[0] === "float").at(-1)[1].kind === "pop",
    );
    const empty = await page.evaluate(
      () => msg.filter((m) => m[0] === "float").at(-1)[1],
    );
    assert(
      empty.h < 230 &&
        empty.w <= 380 &&
        empty.x + empty.w <= 1180 &&
        empty.y > 0,
    );
    const icon = await page
      .locator('#bar [data-act="transfers"]')
      .boundingBox();
    assert.equal(empty.y, Math.round(icon.y + icon.height + 5));
    assert.equal(
      empty.x,
      Math.round(
        Math.min(
          1180 - empty.w - 10,
          Math.max(10, icon.x + (icon.width - empty.w) / 2),
        ),
      ),
    );
    await paint(empty);
    assert(await child.isVisible("#transferEmpty"));
    if (process.env.LANTERN_CAPTURE)
      await child.screenshot({
        path: process.env.LANTERN_CAPTURE + "empty.png",
      });
    await page.evaluate(() =>
      updateTransfers(
        Array.from({ length: 14 }, (_, i) => [
          i + 1,
          "sample " + i + ".zip",
          "Downloading",
          1840000,
          6000000,
        ]),
        1000,
      ),
    );
    await page.waitForFunction(
      (id) => msg.filter((m) => m[0] === "float").at(-1)[1].id > id,
      empty.id,
    );
    const busy = await page.evaluate(
      () => msg.filter((m) => m[0] === "float").at(-1)[1],
    );
    await paint(busy);
    assert(
      await child.evaluate(
        () =>
          document.querySelector("#transferList").scrollHeight >
          document.querySelector("#transferList").clientHeight,
      ),
    );
    if (process.env.LANTERN_CAPTURE)
      await child.screenshot({
        path: process.env.LANTERN_CAPTURE + "list.png",
      });
    await page.evaluate((id) => receive(["panelAction", id, 0]), empty.id);
    assert(await page.isVisible("#pop"));
    await child.click('[data-act="dismiss"]');
    await page.evaluate(
      (click) => receive(["panelAction", ...click]),
      await child.evaluate(() => msg.at(-1)),
    );
    assert(await page.isHidden("#pop"));
    await page.evaluate(() => {
      db.searches = ["erase me"];
      settings(11);
    });
    await page.uncheck("[data-pref=recentSearches]");
    assert.deepEqual(
      await page.evaluate(
        () => msg.filter((m) => m[0] === "save").at(-1)[1].searches,
      ),
      [],
    );
    await page.evaluate(() => dismiss());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#bar [data-act=bookmark]");
    assert.equal(
      await page.evaluate(
        () => document.querySelector("aside").getAnimations().length,
      ),
      0,
    );
    await page.click("#bar [data-act=bookmark]");
    const priv = await tab();
    await priv.evaluate(() =>
      receive([
        "init",
        {
          prefs: {
            onlineSuggest: true,
            recentSearches: true,
            uiLanguage: "en",
          },
          searches: ["not private"],
        },
        "macos",
        { private: true },
      ]),
    );
    await priv.fill("#url", "private search");
    await priv.waitForTimeout(350);
    await priv.keyboard.press("Enter");
    assert(
      await priv.evaluate(
        () =>
          !msg.some((m) => m[0] === "suggest" || m[0] === "save") &&
          !db.searches.length,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Search, keyboard, history, private mode, floating panel and reduced motion passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
