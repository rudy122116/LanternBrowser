// Fresh renderer, shared Chromium process. Measures local shell initialization,
// not process launch or native webview creation. No external network required.
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  path = require("path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (const dir of process.argv.slice(2).length
      ? process.argv.slice(2)
      : ["."]) {
      const read = (f) => fs.readFileSync(path.join(dir, f), "utf8"),
        packed = fs.existsSync(path.join(dir, "ui/packed/shell.html"));
      const html = packed
        ? read("ui/packed/shell.html")
        : read("ui/index.html")
            .replace(/\/\*([A-Z]+)\*\//g, (_, name) =>
              read(
                "ui/" +
                  name.toLowerCase() +
                  (name === "STYLE" ? ".css" : ".js"),
              ),
            )
            .replace(
              "__HAVEN__",
              fs
                .readFileSync(path.join(dir, "ui/art/Haven-small.jpg"))
                .toString("base64"),
            );
      const samples = [];
      for (let run = 0; run < 8; run++) {
        const page = await browser.newPage({
          viewport: { width: 1180, height: 790 },
          offline: true,
        });
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.evaluate(() => {
          window.ipc = {
            postMessage: (s) => {
              if (JSON.parse(s)[0] === "ready")
                queueMicrotask(() => receive(["init", {}, "windows"]));
            },
          };
        });
        const start = performance.now();
        await page.setContent(html);
        await page.waitForFunction(
          () => document.querySelector("#start")?.childElementCount > 0,
          null,
          { timeout: 10000 },
        );
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => r())),
            ),
        );
        const elapsed = performance.now() - start;
        const cdp = await page.context().newCDPSession(page);
        await page.requestGC();
        const heap = await cdp.send("Runtime.getHeapUsage");
        if (errors.length) throw Error(errors.join("\n"));
        if (run)
          samples.push([
            +elapsed.toFixed(2),
            heap.usedSize,
            heap.embedderHeapUsedSize,
          ]);
        await page.close();
      }
      const median = samples[0].map(
        (_, i) => samples.map((s) => s[i]).sort((a, b) => a - b)[3],
      );
      console.log(
        JSON.stringify({
          dir,
          engine: browser.version(),
          bytes: Buffer.byteLength(html),
          metrics: ["readyAndTwoFramesMs", "usedJSBytes", "embedderBytes"],
          median,
          samples,
        }),
      );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
