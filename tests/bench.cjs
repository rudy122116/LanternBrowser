const { chromium } = require("playwright-core"),
  fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (const dir of process.argv.length > 2 ? process.argv.slice(2) : ["."]) {
      const file = (k) => fs.readFileSync(dir + "/ui/" + k, "utf8");
      const page = await browser.newPage();
      page.on("pageerror", console.error);
      await page.context().setOffline(true);
      await page.evaluate(() => {
        window.metrics = [];
        window.transmitted = 0;
        window.ipc = {
          postMessage(s) {
            metrics.push(JSON.parse(s)[0]);
            window.transmitted += s.length;
          },
        };
      });
      await page.setContent(
        fs.existsSync(dir + "/ui/packed/shell.html")
          ? file("packed/shell.html")
          : file("index.html")
              .replace("/*STYLE*/", () => file("style.css"))
              .replace("/*MODEL*/", () => file("model.js"))
              .replace("/*CATALOG*/", () => file("catalog.js"))
              .replace("/*HOME*/", () => file("home.js"))
              .replace("__HAVEN__", () =>
                fs
                  .readFileSync(dir + "/ui/art/Haven-small.jpg")
                  .toString("base64"),
              )
              .replace("/*RUNTIME*/", () => file("runtime.js"))
              .replace("/*COAST*/", () => file("coast.js"))
              .replace(
                "/*SHELL*/",
                () => file("tabSearch.js") + "\n" + file("shell.js"),
              )
              .replace(
                "__ICON__",
                "data:image/png;base64," +
                  fs
                    .readFileSync(dir + "/src-tauri/icons/brand.png")
                    .toString("base64"),
              ),
      );
      console.log(
        dir,
        await page.evaluate(() => {
          receive(["init", {}, "windows"]);
          settings(1);
          metrics.length = 0;
          const time = (fn) => {
            let start = performance.now();
            for (let i = 0; i < 100; i++) fn(i);
            return Math.round((performance.now() - start) * 10) / 10;
          };
          let repeat = time(() =>
              document.querySelector('[data-cat="1"]').click(),
            ),
            ipc = metrics.length,
            animations = document.querySelector("#rows").getAnimations().length;
          let alternate = time((i) => settings(i % 2));
          dismiss();
          let homeMenus = time(() => {
            pop("menu");
            dismiss(true);
          });
          for (let i = 0; i < 50; i++) add("https://example.com/" + i);
          draw();
          let titles = time((i) => receive(["title", current.id, String(i)])),
            switches = time((i) => selectTab(tabs[1 + (i % 50)]));
          db.history = Array.from({ length: 400 }, (_, i) => ({
            title: "Example " + i,
            url: "https://example.com/page/" + i,
          }));
          save();
          window.transmitted = 0;
          for (let i = 0; i < 20; i++) save();
          const saveChars = window.transmitted;
          window.transmitted = 0;
          const complete = time(() =>
            receive(["url", current.id, current.url, true]),
          );
          const historyChars = window.transmitted;
          const hits = time(() =>
            receive(["blocked", current.id, 1, "ads.example"]),
          );
          metrics.length = 0;
          const startBackground = performance.now();
          for (let n = 0; n < 50; n++)
            openLink("https://example.org/" + n, false);
          const backgroundOpens = metrics.filter((x) => x === "open").length;
          const backgroundTime =
            Math.round((performance.now() - startBackground) * 10) / 10;
          db.history = Array.from({ length: 1000 }, (_, i) => ({
            title: "Page " + i,
            url: "https://example.test/" + i,
          }));
          librarySection = "history";
          if (!side) toggleLibrary();
          else library();
          const renderedRows = document.querySelectorAll(".libRow").length;
          toggleLibrary();
          // Isolate age-based unloading, independent of the live tab budget.
          p.tabBudget = 0;
          p.keepAwake = "";
          const now = Date.now();
          const seeded = Array.from({ length: 10 }, (_, i) =>
            makeTab("https://idle.example/" + i),
          );
          for (const t of seeded) {
            t.ready = true;
            t.last = now - 20 * 60000;
            tabs.push(t);
          }
          seeded[0].pinned = true;
          seeded[1].playing = true;
          seeded[2].edited = true;
          unloadIdle(now);
          const released = seeded.filter((t) => t.sleep).length;
          if (seeded.slice(0, 3).some((t) => t.sleep))
            throw Error("protected tab discarded");
          return {
            backgroundTime,
            renderedRows,
            released,
            backgroundOpens,
            historyChars,
            saveChars,
            repeat,
            ipc,
            animations,
            alternate,
            homeMenus,
            titles,
            switches,
            complete,
            hits,
          };
        }),
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
