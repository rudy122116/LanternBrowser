// External benchmark, no profile access. Simulates website scripts only, without the native browser process or request filters.
const { chromium } = require("playwright-core"),
  fs = require("fs");
(async () => {
  let b = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
    p.on("requestfailed", (q) =>
      console.log(q.url().slice(0, 125), q.failure()),
    );
    p.on("pageerror", (e) => console.log(e.message.slice(0, 110)));
    console.log(b.version());
    let dir = process.argv[2] || ".";
    const packed = fs.existsSync(dir + "/ui/packed/content.js");
    if (dir !== "--plain") {
      for (let f of ["privacy", "content"])
        await p.addInitScript({
          content:
            "window.ipc={postMessage(){}};" +
            fs
              .readFileSync(
                dir + (packed ? "/ui/packed/" : "/ui/") + f + ".js",
                "utf8",
              )
              .replace("__MODE__", "Balanced")
              .replaceAll("__NETWORK_MODE__", "native")
              .replaceAll("__PLAYER_SITES__", ""),
        });
      await p.addInitScript({
        content:
          "document.addEventListener('DOMContentLoaded',()=>window.__lanternApply?.({block:true,cosmetic:true,keys:{},rules:{css:['.ad']}}))",
      });
    }
    await p.goto("https://browserbench.org/Speedometer3.1/", {
      timeout: 50000,
    });
    console.log((await p.locator("body").innerText()).slice(0, 300));
    await p
      .getByRole("button", { name: "Start Test" })
      .click({ timeout: 15000 });
    for (let i = 0; i < 270; i++) {
      await p.waitForTimeout(5000);
      let t = await p.locator("body").innerText();
      console.log(t.slice(0, 215));
      if (t.includes("Score")) {
        console.log(t.slice(0, 600));
        return;
      }
    }
    throw Error("Speedometer did not finish in time");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
