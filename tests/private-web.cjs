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
    const engine = "Lantern Private Web (Alpha)";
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
    await init(page);
    const search = async (q, selector = "#webInput", target = page) => {
      await target.fill(selector, q);
      await target.press(selector, "Enter");
    };
    await page.fill("#homeSearch", "canary draft");
    await page.waitForTimeout(430);
    await page.press("#homeSearch", "Enter");
    assert(await page.isVisible(".webEmpty"));
    await search("rust programming", "#url");
    const first = page.locator(".webHit b").first();
    assert.equal(await first.innerText(), "The Rust Programming Language");
    for (const width of [1440, 840, 600, 1180]) {
      await page.setViewportSize({ width, height: 790 });
      assert(
        await page.evaluate(() => {
          const main = document.querySelector("main"),
            r = document.querySelector("#start.webPage");
          return (
            r &&
            Math.abs(r.offsetWidth - main.clientWidth) < 2 &&
            main.scrollWidth <= main.clientWidth + 1
          );
        }),
        "Full tab at " + width,
      );
    }
    await search("pythno");
    assert.equal(await first.innerText(), "Python");
    await search("site:nasa.gov mars");
    assert.equal(await first.innerText(), "Mars");
    await search('"solar system" -universe');
    assert.equal(await first.innerText(), "Solar System");
    await search("photos");
    const category = async (name) =>
      page
        .locator("#webFilters button")
        .filter({ hasText: new RegExp("^" + name + "$") })
        .click();
    await category("Photos");
    await page.evaluate(fs.readFileSync("ui/packed/photos.js", "utf8"));
    assert.equal(
      await page.locator('.webHit img[src^="data:image/webp"]').count(),
      3,
    );
    await search("headphones");
    await category("Shopping");
    assert((await page.locator(".webHit").count()) >= 2);
    assert.equal(
      await page.locator('.webHit:not([data-url^="https://"])').count(),
      0,
    );
    await search("blender");
    await category("Videos");
    assert((await page.locator(".webHit").count()) >= 3);
    await search("atlascanary");
    const file = async (pages) => {
      const chooser = page.waitForEvent("filechooser");
      await page.click("#addPack");
      await (
        await chooser
      ).setFiles({
        name: "index.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({ format: "lantern-index-1", pages }),
        ),
      });
    };
    await file([
      [
        "https://example.org/atlas",
        "Atlascanary <img>",
        "A collection of maps",
        "Maps",
      ],
    ]);
    await page.waitForSelector(".webHit");
    await category("Maps");
    assert.equal(await first.innerText(), "Atlascanary <img>");
    assert.equal(await page.locator(".webHit img").count(), 0);
    await file([["javascript:alert(1)", "Atlascanary", "no", "Maps"]]);
    await page.waitForTimeout(100);
    assert.equal(await first.innerText(), "Atlascanary <img>");
    await page.click("#removePack");
    assert(await page.isVisible(".webEmpty"));
    assert.doesNotMatch(
      await page.evaluate(() => JSON.stringify(msg)),
      /atlascanary/i,
    );
    await search("canary");
    await page.click("#indexButton");
    assert.deepEqual(
      await page.evaluate(() => msg.filter((m) => m[0] === "webIndex")),
      [
        ["webIndex", "load"],
        ["webIndex", "refresh"],
      ],
    );
    await page.evaluate(() =>
      receive([
        "indexUpdate",
        {
          sources: ["https://www.nasa.gov/feed/"],
          ok: 1,
          updated: 1700000000,
          pages: [
            [
              "https://www.nasa.gov/zz",
              "Canary <b>safe</b>",
              "<img src=x>",
              "Science",
            ],
            ["javascript:alert(1)", "canary", "no", "Science"],
          ],
        },
        true,
      ]),
    );
    assert.equal(await first.innerText(), "Canary <b>safe</b>");
    assert.equal(await page.locator(".webHit").count(), 1);
    assert.equal(await page.locator(".webHit img").count(), 0);
    assert.doesNotMatch(
      await page.evaluate(() => JSON.stringify(msg)),
      /canary|rust programming|pythno|solar system/i,
    );
    assert.deepEqual(
      await page.evaluate(() =>
        msg.filter((m) => ["privateWeb", "suggest", "open"].includes(m[0])),
      ),
      [],
    );
    await first.click();
    assert(
      await page.evaluate(() =>
        msg.some(
          (m) => m[0] === "open" && m.includes("https://www.nasa.gov/zz"),
        ),
      ),
    );
    const secret = await tab();
    await init(secret, true);
    await search("rust", "#url", secret);
    assert(await secret.isVisible(".webHit"));
    assert(!(await secret.isVisible("#indexButton")));
    assert(
      !(await secret.evaluate(() => msg.some((m) => m[0] === "webIndex"))),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Full-tab ranking, feed updates, inert content, query isolation and private mode passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
