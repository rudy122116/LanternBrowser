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
    const init = async (p, os, info = {}) =>
      p.evaluate(
        ([os, info]) =>
          receive([
            "init",
            {
              prefs: { uiLanguage: "en", animations: false, restore: true },
              session: ["https://work.example.test/x?token=hidden#frag"],
            },
            os,
            info,
          ]),
        [os, info],
      );
    const shelf = {
      profiles: [
        { id: "default", name: "Default" },
        { id: "x", name: "Work <b>safe</b>" },
      ],
      apps: [],
      canCreate: true,
    };
    await init(page, "windows", { clipFlyouts: true });
    await page.click('#bar [data-act="menu"]');
    await page.click('#pop [data-act="installApp"]');
    assert.equal(
      await page.evaluate(
        () => msg.filter((m) => m[0] === "libraryCommand").at(-1)[1],
      ),
      "list",
    );
    const result = async (data) =>
      page.evaluate((data) => receive(["libraryState", data]), data);
    await result(shelf);
    assert(await page.isVisible("#appName"));
    assert.equal(await page.locator("#identityPanel b").count(), 0);
    await page.fill("#appName", "Work app");
    await page.click('[data-identity="install"]');
    assert.deepEqual(
      await page.evaluate(() =>
        msg
          .filter((m) => m[0] === "libraryCommand")
          .at(-1)
          .slice(1, 4),
      ),
      ["install", "Work app", "https://work.example.test/x"],
    );
    shelf.apps.push({
      id: "test",
      name: "Work app",
      url: "https://work.example.test/x",
    });
    await result(shelf);
    await page.click('[data-identity="launch"]');
    assert.equal(await page.evaluate(() => msg.at(-1)[1]), "launch");
    await result(shelf);
    await page.fill("#profileLabel", "School");
    await page.click('[data-identity="create"]');
    assert.deepEqual(await page.evaluate(() => msg.at(-1).slice(1, 3)), [
      "create",
      "School",
    ]);
    await result(shelf);
    await page.click('[data-identity="switch"]');
    assert.equal(await page.evaluate(() => msg.at(-1)[1]), "switch");
    await result(shelf);
    await page.click('[data-identity="remove"]');
    assert.equal(
      await page.locator('[data-identity="remove"]').innerText(),
      "Confirm",
    );
    await page.click('[data-identity="remove"]');
    assert.equal(await page.evaluate(() => msg.at(-1)[1]), "remove");
    await result(shelf);
    await page.click('[data-cat="16"]');
    await page.check('[data-pref="devicePrivacy"]');
    assert(
      await page.evaluate(
        () => msg.filter((m) => m[0] === "save").at(-1)[1].prefs.devicePrivacy,
      ),
    );
    for (const os of ["macos", "windows"]) {
      const app = await tab();
      await init(app, os, {
        profileId: "x",
        profileName: "Work",
        siteApp: { name: "News", url: "https://news.example/" },
      });
      assert.equal(
        await app.evaluate(() => current.url),
        "https://news.example/",
      );
      assert.equal(await app.evaluate(() => tabs.length), 1);
      assert(await app.isHidden("#tabs"));
      assert(await app.isVisible("#url"));
      await app.evaluate(() => save());
      assert(!(await app.evaluate(() => msg.some((m) => m[0] === "save"))));
      const priv = await tab();
      await init(priv, os, { private: true });
      await priv.evaluate(() => settings(0));
      assert(!(await priv.isVisible('[data-cat="21"]')));
      assert(
        !(await priv.evaluate(() =>
          msg.some((m) => m[0] === "libraryCommand"),
        )),
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "App launch, clean URLs, profile actions, device protection and incognito passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
