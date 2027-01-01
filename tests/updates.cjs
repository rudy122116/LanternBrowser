const fs = require("node:fs"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (const os of ["windows", "macos"]) {
      const page = await browser.newPage({ offline: true });
      page.setDefaultTimeout(4500);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.evaluate(() => {
        window.msg = [];
        window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
      });
      await page.setContent(fs.readFileSync("ui/packed/shell.html", "utf8"));
      await page.evaluate((os) => {
        receive(["init", { prefs: { uiLanguage: "en" } }, os]);
        settings(16);
      }, os);
      const js = page.locator("[data-pref=disableJs]");
      assert(!(await js.isChecked()));
      await js.check();
      assert(
        await page.evaluate(
          () => msg.filter((m) => m[0] === "save").at(-1)[1].prefs.disableJs,
        ),
      );
      await page.evaluate(() => settings(8));
      const button = page.locator("#softwareUpdate button");
      assert(await page.isChecked("[data-pref=checkAtStartup]"));
      await page.uncheck("[data-pref=checkAtStartup]");
      await page.evaluate(() => updateAction(true));
      assert(
        !(await page.evaluate(() => msg.some((m) => m[0] === "checkUpdate"))),
      );
      await page.check("[data-pref=checkAtStartup]");
      assert(
        await page.evaluate(
          () =>
            msg.filter((m) => m[0] === "save").at(-1)[1].prefs.checkAtStartup,
        ),
      );
      await page.evaluate(() => updateAction(true));
      assert(await button.isDisabled());
      assert.equal(await page.evaluate(() => msg.at(-1)[0]), "checkUpdate");
      await page.evaluate(() => receive(["update", "current"]));
      assert.match(await page.innerText("#softwareUpdate"), /up to date/);
      await button.click();
      await page.evaluate(() =>
        receive(["update", "available", "4.1.0", 1048576]),
      );
      assert.match(await page.innerText("#softwareUpdate"), /4.1.0/);
      assert.equal(await button.innerText(), "Update & close");
      assert(
        !(await page.evaluate(() =>
          msg.some((m) => m[0] === "downloadUpdate"),
        )),
      );
      await page.evaluate(() =>
        receive(["transfers", [[42, "test.zip", "Downloading", 50, 100]]]),
      );
      await button.click();
      assert(
        !(await page.evaluate(() =>
          msg.some((m) => m[0] === "downloadUpdate"),
        )),
      );
      await page.evaluate(() =>
        receive(["transfers", [[42, "test.zip", "Complete", 100, 100]]]),
      );
      await button.click();
      assert.equal(await page.evaluate(() => msg.at(-1)[0]), "downloadUpdate");
      assert(await button.isDisabled());
      await page.evaluate(() =>
        receive(["update", "error", "Setup did not open."]),
      );
      assert.match(
        await page.innerText("#softwareUpdate"),
        /Setup did not open/,
      );
      await button.click();
      assert.equal(await page.evaluate(() => msg.at(-1)[0]), "checkUpdate");
      assert(
        !(await page.evaluate(() => msg.some((m) => m[0] === "updateFolder"))),
      );
      await page.evaluate(() => settings(16));
      assert(await js.isChecked());
      await js.uncheck();
      assert.equal(await page.evaluate(() => p.disableJs), false);
      assert.deepEqual(errors, []);
      await page.close();
    }
    const priv = await browser.newPage({ offline: true });
    await priv.evaluate(() => {
      window.msg = [];
      window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
    });
    await priv.setContent(fs.readFileSync("ui/packed/shell.html", "utf8"));
    await priv.evaluate(() => {
      receive([
        "init",
        { prefs: { checkAtStartup: true, disableJs: true } },
        "windows",
        { private: true },
      ]);
      settings(8);
      updateAction();
    });
    assert(
      await priv.evaluate(
        () =>
          p.disableJs &&
          !document.querySelector(
            "#softwareUpdate,[data-pref=checkAtStartup]",
          ) &&
          !msg.some((m) => m[0] === "checkUpdate"),
      ),
    );
    console.log(
      "Update controls, private mode and JavaScript preferences passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
