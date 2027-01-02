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
    await init(page, false, {
      theme: "Safari",
      nightTheme: "Safari",
      liquidGlass: true,
      indexRefresh: true,
    });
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
      "Lantern Private Web (Alpha)",
    ]);
    assert.equal(
      await select.locator(":checked").textContent(),
      "Lantern Private Web (Alpha)",
    );
    assert.equal(await page.isChecked("[data-pref=indexRefresh]"), false);
    assert(await page.isDisabled("[data-pref=onlineSuggest]"));
    await select.selectOption({ label: "Google" });
    assert(await page.isEnabled("[data-pref=onlineSuggest]"));
    assert(await page.isChecked("[data-pref=onlineSuggest]"));
    await page.click('#cats [data-cat="13"]');
    assert.doesNotMatch(await page.innerText("#settings"), /Safari/);
    await page.click('#cats [data-cat="20"]');
    assert.doesNotMatch(await page.innerText("#settings"), /Liquid Glass/);
    assert.deepEqual(errors, []);
    console.log("Legacy preference migration and provider switching passed.");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
