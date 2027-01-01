const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (const mode of ["Off", "Balanced", "Strict", "Protected"]) {
      const page = await browser.newPage();
      await page.context().setOffline(true);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.addInitScript({
        content: fs
          .readFileSync(
            process.env.PACKED ? "ui/packed/privacy.js" : "ui/privacy.js",
            "utf8",
          )
          .replace("__MODE__", mode),
      });
      await page.goto(
        "data:text/html," +
          encodeURIComponent(
            '<html><body><canvas width="16" height="16"></canvas><iframe srcdoc="<canvas></canvas>"></iframe></body></html>',
          ),
      );
      for (const frame of page.frames()) {
        const result = await frame.evaluate(async () => {
          const canvas = document.querySelector("canvas");
          const ctx = canvas.getContext("2d");
          ctx.fillText("test", 0, 10);
          const check = (fn) => {
            try {
              fn();
              return true;
            } catch (err) {
              if (err.name !== "SecurityError") throw err;
              return false;
            }
          };
          const audio = new OfflineAudioContext(1, 100, 44100);
          return [
            navigator.hardwareConcurrency,
            check(() => canvas.toDataURL()),
            check(() => ctx.getImageData(0, 0, 1, 1)),
            await audio.startRendering().then(
              () => true,
              () => false,
            ),
          ];
        });
        if (mode === "Protected") {
          assert.equal(result[0], undefined);
          const devices = await frame.evaluate(() => [
            navigator.getGamepads?.().length ?? 0,
            typeof window.WebGLRenderingContext !== "undefined",
          ]);
          assert.equal(devices[0], 0);
        }
        if (mode !== "Off" && mode !== "Protected") assert.equal(result[0], 4);
        assert.deepEqual(
          result.slice(1),
          Array(3).fill(mode !== "Strict" && mode !== "Protected"),
        );
      }
      assert.equal(page.frames().length, 2);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log("Privacy modes passed in main and embedded documents");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
