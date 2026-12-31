const assert = require("node:assert/strict"),
  fs = require("fs"),
  { chromium } = require("playwright-core");
const read = (name) => fs.readFileSync("ui/packed/" + name, "utf8");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1180, height: 790 },
    });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on("pageerror", (err) => {
      errors.push(err.message);
      console.error(err.stack);
    });
    await page.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    const html = read("shell.html")
      .replace("script-src 'unsafe-inline'", "script-src 'nonce-bGFudGVybg=='")
      .replaceAll("<script>", '<script nonce="bGFudGVybg==">');
    await page.setContent(html);
    const load = async (key) => {
      await page.waitForFunction(
        (k) => msg.some((m) => m[0] === "module" && m[1] === k),
        key,
      );
      await page.evaluate(read(key + ".js"));
    };
    await page.evaluate(() =>
      receive([
        "init",
        { prefs: { uiLanguage: "en", wall: "Haven" } },
        "windows",
      ]),
    );
    assert.equal(
      await page.evaluate(() => msg.some((m) => m[0] === "module")),
      false,
    );
    // The full-size request is made once, even after repeated repaints.
    assert.deepEqual(
      await page.evaluate(() => {
        paintWall();
        paintWall();
        return msg.filter((m) => m[0] === "art");
      }),
      [["art", 1672]],
    );
    await page.evaluate(() => showFavoriteForm());
    await load("catalog");
    assert((await page.locator("#markChoices button").count()) > 60);
    await page.evaluate(() => {
      dismiss();
      p.uiLanguage = "pl";
      localizeChrome();
    });
    await load("lang-pl");
    assert.equal(await page.evaluate(() => tr("Settings")), "Ustawienia");
    await page.evaluate(() => {
      p.uiLanguage = "en";
      localizeChrome();
      p.theme = "Safari";
      p.safariHome = true;
      theme();
      draw();
    });
    await load("coast");
    assert.equal(await page.locator(".coastTile").count(), 12);
    await page.evaluate(() => {
      db.history = Array.from({ length: 1000 }, (_, i) => ({
        title: "Page " + i,
        url: "https://example.test/" + i,
      }));
      save();
      save();
      librarySection = "history";
      toggleLibrary();
    });
    const result = await page.evaluate(() => {
      const writes = msg.filter((m) => m[0] === "save");
      const pane = document.querySelector("#libResults");
      pane.scrollTop = pane.scrollHeight;
      return [
        writes.at(-2)[1].history.length,
        Object.hasOwn(writes.at(-1)[1], "history"),
        document.querySelectorAll(".libRow").length,
      ];
    });
    assert.deepEqual(result.slice(0, 2), [1000, false]);
    assert(result[2] < 40 && result[2] > 0);
    await page.waitForSelector('[data-list="history"][data-index="999"]');
    await page.fill("#libSearch", "Page 777");
    await page.waitForSelector('[data-list="history"][data-index="777"]');
    assert.equal(await page.locator(".libRow").count(), 1);
    await page.evaluate(() => {
      updateTransfers([[7, "large.bin", "Downloading", 2, 4]]);
      updateTransfers([[7, "", "Complete", 4, 4]]);
    });
    assert.equal(await page.evaluate(() => transfers.get(7).name), "large.bin");
    // A translated label must never win a race against a later language choice.
    await page.evaluate(() => {
      p.uiLanguage = "de";
      localizeChrome();
      p.uiLanguage = "en";
      localizeChrome();
    });
    await load("lang-de");
    assert.equal(await page.evaluate(() => tr("Settings")), "Settings");
    await page.evaluate(() => {
      p.uiLanguage = "de";
      localizeChrome();
    });
    assert.equal(await page.evaluate(() => tr("Settings")), "Einstellungen");
    assert.equal(
      await page.evaluate(
        () => msg.filter((m) => m[0] === "module" && m[1] === "lang-de").length,
      ),
      1,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Packed assets, deferred modules, 1000-row history, save and transfer deltas passed.",
      result,
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
