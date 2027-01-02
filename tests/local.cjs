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
    await page.keyboard.press("Control+,");
    await page.click('#cats [data-cat="11"]');
    const select = page.locator('select[data-pref="engine"]');
    assert.deepEqual(await select.locator("option").allTextContents(), [
      "DuckDuckGo",
      "Google",
      "Brave",
      "Bing",
      "Ecosia",
      "Wikipedia",
      "Kagi",
      "Custom",
      engine,
      "Lantern Private Web (Alpha)",
    ]);
    await select.selectOption({ label: engine });
    await page.keyboard.press("Escape");
    assert.ok(
      await page.evaluate(
        (e) => msg.some((m) => m[0] === "save" && m[1]?.prefs.engine === e),
        engine,
      ),
    );
    await page.fill("#homeSearch", "krakow");
    await page.waitForTimeout(450);
    assert.match(await page.innerText("#suggest"), /Café/);
    await page.press("#homeSearch", "Enter");
    assert.equal(await page.locator(".localHit").count(), 3);
    await page.click('[data-scope="reading"]');
    assert.equal(await page.locator(".localHit").count(), 1);
    await page.fill("#localInput", "cafe");
    await page.press("#localInput", "Enter");
    assert.match(await page.innerText(".localHit b"), /Kraków/);
    for (const text of ["!g canary secret", "canary secret", "oops"]) {
      await page.fill("#url", text);
      await page.waitForTimeout(320);
      await page.press("#url", "Enter");
      assert.equal(await page.inputValue("#localInput"), text);
      assert.equal(await page.locator(".localHit").count(), 0);
    }
    assert.ok(
      await page.evaluate(
        () =>
          !msg.some(
            (m) =>
              ["suggest", "open"].includes(m[0]) ||
              JSON.stringify(m).includes("canary"),
          ),
      ),
    );
    await page.click(".localBrand button");
    await page.fill("#url", "rust");
    await page.press("#url", "Enter");
    await page.click('.localHit[data-url="https://servo.org/"]');
    assert.ok(
      await page.evaluate(() =>
        msg.some((m) => m[0] === "open" && m[2] === "https://servo.org/"),
      ),
    );
    await page.evaluate(() =>
      receive(["title", msg.find((m) => m[0] === "open")[1], "<Servo>"]),
    );
    assert.equal(await page.innerText("#pageName"), "<Servo>");
    await page.fill("#url", "servo");
    await page.press("#url", "Enter");
    await page.click(".localHit[data-tab]");
    assert.equal(await page.innerText("#pageName"), "<Servo>");
    const priv = await tab();
    await init(priv, true, { suggestions: false });
    await priv.fill("#url", "krakow");
    await priv.press("#url", "Enter");
    assert.equal(await priv.locator(".localHit").count(), 0);
    assert.equal(await priv.locator("[data-scope=history]").count(), 0);
    assert.ok(await priv.locator("#suggest").isHidden());
    await priv.fill("#url", "example.org");
    await priv.press("#url", "Enter");
    assert.ok(
      await priv.evaluate(() =>
        msg.some((m) => m[0] === "open" && m[2] === "https://example.org/"),
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Local alpha picker, privacy, matching, title, switching and direct URLs passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
