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
    await page.evaluate(() =>
      receive([
        "init",
        { prefs: { uiLanguage: "en", animations: false } },
        "windows",
        { clipFlyouts: true },
      ]),
    );
    await page.fill("#url", "https://example.test/");
    await page.keyboard.press("Enter");
    await page.evaluate(() => {
      msg.length = 0;
    });
    const button = (k) => page.locator('#bar [data-act="' + k + '"]');
    for (const action of ["menu", "transfers", "dark", "shield"]) {
      await button(action).click();
      await page.waitForFunction(() => msg.some((m) => m[0] === "float"));
      const clip = await page.evaluate(
        () => msg.filter((m) => m[0] === "float").at(-1)[1],
      );
      assert(!("html" in clip) && clip.w > 100 && clip.h > 40);
      assert(await page.isHidden("#backdrop"));
      assert(await page.isVisible("#pop"));
      if (action === "transfers") {
        await page.evaluate(() =>
          receive(["transfers", [[4, "example.zip", "Downloading", 50, 100]]]),
        );
        const bar = page.locator("#bar .transferMeter");
        const box = await bar.boundingBox();
        assert(box.width >= 20 && box.height >= 3);
        assert.equal(
          (await bar.locator("i").boundingBox()).width,
          box.width / 2,
        );
        await page.evaluate(() =>
          receive(["transfers", [[4, "example.zip", "Downloading", 54, -1]]]),
        );
        assert(await page.isVisible(".transferMeter.unknown"));
        await page.evaluate(() =>
          receive(["transfers", [[4, "example.zip", "Complete", 100, 100]]]),
        );
        assert(await page.isHidden(".transferMeter"));
        await button(action).click();
      } else await page.evaluate(() => receive(["outside"]));
      assert(await page.isHidden("#pop"));
      assert(await page.evaluate(() => msg.some((m) => m[0] === "unfloat")));
      assert(
        await page.evaluate(() =>
          msg.filter((m) => m[0] === "show").every((m) => m[1] > 0),
        ),
      );
      await page.evaluate(() => {
        msg.length = 0;
      });
    }
    await button("bookmark").click();
    assert(await page.isVisible("aside"));
    await button("bookmark").click();
    assert(await page.isHidden("aside"));
    assert(
      await page.evaluate(() =>
        msg.filter((m) => m[0] === "show").every((m) => m[1] > 0),
      ),
    );
    await button("overview").click();
    await page.waitForFunction(() => msg.some((m) => m[0] === "float"));
    assert(await page.isHidden("#backdrop"));
    assert(await page.isVisible("#findTab"));
    await page.fill("#findTab", "no-such-site");
    assert(await page.isVisible("#results p"));
    await page.fill("#findTab", "example.test");
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.locator("#results .focusedTab").count(), 1);
    await page.keyboard.press("Enter");
    assert(await page.isHidden("#pop"));
    await button("overview").click();
    await button("overview").click();
    assert(await page.isHidden("#pop"));
    assert(
      await page.evaluate(() =>
        msg.filter((m) => m[0] === "show").every((m) => m[1] > 0),
      ),
    );
    const child = await tab(
      fs
        .readFileSync("src-tauri/src/panel.html", "utf8")
        .replace("/*TAB_SEARCH*/", () =>
          fs.readFileSync("ui/tabSearch.js", "utf8"),
        )
        .replace(
          "/*CHROME*/",
          () => html.split("<style>")[1].split("</style>")[0],
        ),
    );
    await child.evaluate(() =>
      window.paint({
        id: 42,
        motion: 0,
        html: '<div id="pop"><input id="findTab"><div id="results"><button data-tab="1" data-match="first">first</button><button data-tab="2" data-match="second">second</button><p hidden>None</p></div></div>',
      }),
    );
    await child.fill("#findTab", "second");
    await child.keyboard.press("Enter");
    assert.deepEqual(await child.evaluate(() => msg.at(-1)), [42, 1]);
    assert.deepEqual(errors, []);
    console.log(
      "Website visibility, clip geometry, download progress and bookmarks passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
