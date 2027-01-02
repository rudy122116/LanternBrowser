const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright-core");
const html = fs.readFileSync(
  process.env.LANTERN_SHELL || "ui/packed/shell.html",
  "utf8",
);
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
    const engine = "Lantern Local (Alpha)";
    const init = async (target, priv = false, more = {}) =>
      target.evaluate(
        ([engine, priv, more]) =>
          receive([
            "init",
            {
              prefs: {
                uiLanguage: "en",
                engine,
                onlineSuggest: true,
                remember: true,
                recentSearches: true,
                animations: false,
                restore: true,
                ...more,
              },
              bookmarks: [
                { title: "Café – Kraków", url: "https://example.org/cafe" },
                { title: "Oops", url: "javascript:alert(1)" },
              ],
              reading: [
                {
                  title: "Kraków dictionary",
                  url: "https://example.org/dictionary",
                },
              ],
              history: [
                { title: "Krakow trip", url: "https://example.org/trip" },
                { title: "Krakow", url: "https://example.org/cafe" },
              ],
            },
            priv ? "macos" : "windows",
            { private: priv },
          ]),
        [engine, priv, more],
      );
    await init(page, false, { engine: "DuckDuckGo" });
    const web = "Lantern Private Web (Alpha)";
    async function choose(engine) {
      await page.keyboard.press("Control+,");
      await page.click('#cats [data-cat="11"]');
      await page
        .locator('select[data-pref="engine"]')
        .selectOption({ label: engine });
      const online = page.locator("[data-pref=onlineSuggest]");
      const isLantern = engine.startsWith("Lantern ");
      assert.equal(await online.isDisabled(), isLantern);
      assert.equal(await online.isChecked(), !isLantern);
      await page.keyboard.press("Escape");
    }
    const sent = (p) =>
      p.evaluate(() => msg.filter((m) => m[0] === "privateWeb"));
    await choose(web);
    await page.fill("#homeSearch", "canary draft");
    await page.waitForTimeout(500);
    assert.deepEqual(await sent(page), []);
    assert.equal(
      await page.evaluate(() => msg.some((m) => m[0] === "suggest")),
      false,
    );
    await page.press("#homeSearch", "Enter");
    assert.deepEqual(await sent(page), [["privateWeb", 1, "canary draft"]]);
    await page.fill("#webInput", "canary final");
    await page.press("#webInput", "Enter");
    assert.deepEqual((await sent(page)).at(-1), [
      "privateWeb",
      2,
      "canary final",
    ]);
    await page.evaluate(() => {
      receive([
        "webAnswer",
        1,
        [{ url: "https://stale.example/", title: "Old" }],
      ]);
      receive([
        "webAnswer",
        2,
        [
          { url: "javascript:alert(1)", title: "bad" },
          {
            url: "https://example.org/answer",
            title: "A <b>safe</b> title",
            snippet: 'A <img src="https://example.org/test"> snippet',
          },
        ],
      ]);
    });
    assert.equal(await page.locator(".webHit").count(), 1);
    assert.equal(await page.innerText(".webHit b"), "A <b>safe</b> title");
    assert.equal(await page.locator(".webHit img").count(), 0);
    assert.equal(await page.innerText("#pageName"), web);
    assert.equal(
      await page.evaluate(() =>
        msg.some(
          (m) =>
            m[0] === "open" ||
            (m[0] === "save" && JSON.stringify(m).includes("canary")),
        ),
      ),
      false,
    );
    await page.click(".webHit");
    assert.ok(
      await page.evaluate(() =>
        msg.some(
          (m) => m[0] === "open" && m[2] === "https://example.org/answer",
        ),
      ),
    );
    await page.click("#tabs .tab:first-child .tabName");
    assert.equal(await page.inputValue("#webInput"), "canary final");
    await page.fill("#url", "!g blocked shortcut");
    await page.press("#url", "Enter");
    assert.equal((await sent(page)).length, 2);
    await page.fill("#url", "canary later");
    await page.press("#url", "Enter");
    await page.evaluate(() => receive(["webAnswer", 3, [], "limited"]));
    assert.match(await page.innerText("#webBody"), /limited searches/);
    await choose(engine);
    assert.equal(await page.locator("#webInput").count(), 0);
    await page.fill("#url", "still offline");
    await page.press("#url", "Enter");
    assert.equal((await sent(page)).length, 3);
    await choose("DuckDuckGo");
    const inc = await tab();
    await init(inc, true, { engine: web, suggestions: false });
    await inc.fill("#url", "canary incognito");
    await inc.press("#url", "Enter");
    assert.deepEqual(await sent(inc), [["privateWeb", 1, "canary incognito"]]);
    await inc.evaluate(() => receive(["webAnswer", 1, []]));
    assert.match(await inc.innerText("#webBody"), /No web results/);
    await inc.fill("#url", "example.org");
    await inc.press("#url", "Enter");
    assert.equal((await sent(inc)).length, 1);
    assert.equal(
      await inc.evaluate(() =>
        msg.some((m) => m[0] === "save" || m[0] === "suggest"),
      ),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Private Web selection, explicit submission, result safety, private windows and offline switching passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
