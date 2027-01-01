// Offline workload. Compare the packed script from two source directories.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--disable-gpu"],
  });
  try {
    for (const dir of process.argv.slice(2)) {
      const page = await browser.newPage();
      await page.route("**/*", (route) =>
        route.fulfill({ contentType: "text/html", body: "<main></main>" }),
      );
      await page.addInitScript({
        content:
          "window.ipc={postMessage(){}};" +
          fs
            .readFileSync(dir + "/ui/packed/content.js", "utf8")
            .replaceAll("__NETWORK_MODE__", "native")
            .replaceAll("__PLAYER_SITES__", "www.youtube.com"),
      });
      await page.goto("https://www.youtube.com/watch?v=fixture");
      const times = await page.evaluate(() => {
        const raw = JSON.stringify({
          contents: {
            items: Array.from({ length: 2500 }, (_, i) => ({
              id: i,
              title: "sample".repeat(26),
              duration: 160,
            })),
          },
        });
        const player = JSON.stringify({
          videoDetails: { title: "Example" },
          adPlacements: [1],
          streamingData: { formats: [1] },
        });
        let checksum = 0;
        const batches = [];
        for (let n = 0; n < 11; n++) {
          const start = performance.now();
          for (let j = 0; j < 20; j++) {
            checksum += JSON.parse(raw).contents.items.length;
            const res = JSON.parse(player);
            if (res.adPlacements || !res.streamingData.formats.length)
              throw Error("Player policy failed");
          }
          batches.push(performance.now() - start);
        }
        return {
          checksum,
          size: raw.length,
          median: batches.slice(2).sort((a, b) => a - b)[4],
        };
      });
      assert.equal(times.checksum, 550000);
      console.log(dir, times);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
