const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const errors = [];
    let html = fs
      .readFileSync(process.env.LANTERN_SHELL || "ui/packed/shell.html", "utf8")
      .replaceAll("__LANTERN_NONCE__", "bGFudGVybg==");
    for (const os of ["windows", "macos"]) {
      const page = await browser.newPage({
        offline: true,
        viewport: { width: 1180, height: 790 },
      });
      page.setDefaultTimeout(5000);
      page.on("pageerror", (err) => {
        errors.push(err.message);
        console.error(err.stack);
      });
      await page.evaluate(() => {
        window.msg = [];
        window.ipc = { postMessage: (s) => msg.push(JSON.parse(s)) };
      });
      await page.setContent(html);
      await page.evaluate(
        (os) =>
          receive([
            "init",
            {
              prefs: {
                uiLanguage: "en",
                wall: "Haven",
                liquidGlass: true,
                showHome: true,
                showTranslator: true,
                showBookmarks: true,
                showShield: true,
              },
            },
            os,
          ]),
        os,
      );
      if (process.env.LANTERN_SHELL)
        assert.equal(
          await page.evaluate(
            () =>
              JSON.parse(
                document.querySelector("meta[name=lantern-spring]").content,
              ).length,
          ),
          37,
        );
      const button = (k) => '#bar [data-tool="' + k + '"]';
      const order = () =>
        page.evaluate(() =>
          Array.from(
            document.querySelectorAll("#bar [data-tool]"),
            (b) => b.dataset.tool,
          ),
        );
      const initial = await order();
      assert.equal(initial.length, 13);
      const drag = async (a, b) => {
        const [start, end] = await Promise.all(
          [a, b].map((k) => page.locator(button(k)).boundingBox()),
        );
        await page.mouse.move(
          start.x + start.width / 2,
          start.y + start.height / 2,
        );
        await page.mouse.down();
        await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
          steps: 10,
        });
        await page.mouse.up();
      };
      await drag("bookmark", "back");
      assert.equal((await order())[1], "bookmark");
      assert.equal(await page.locator("aside").isVisible(), false);
      await page.click(button("bookmark"));
      assert(await page.isVisible("aside"));
      await page.click(button("bookmark"));
      assert(!(await page.isVisible("aside")));
      await drag("transfers", "shield");
      assert.equal((await order())[4], "transfers");
      await page.evaluate(() => {
        updateTransfers([[1, "demo.pdf", "Downloading", 25, 100]]);
        current.count = 25;
        updateShield();
      });
      assert.equal(await page.locator("#shield sup").innerText(), "25");
      assert(await page.locator("#leading .running").count());
      const saved = await page.evaluate(
        () => msg.filter((m) => m[0] === "save").at(-1)[1].prefs,
      );
      assert.equal(saved.toolbarOrder, (await order()).join(" "));
      await page.evaluate((saved) => {
        p = db.prefs = validPrefs(saved);
        localizeChrome();
        theme();
        draw();
      }, saved);
      assert.equal((await order()).join(" "), saved.toolbarOrder);
      assert.equal(await page.locator("#shield").count(), 1);
      assert.equal(
        await page.evaluate(
          () =>
            validPrefs({ toolbarOrder: "new new new", glassLens: 65 })
              .toolbarOrder,
        ),
        "",
      );
      await page.click(button("menu"), { button: "right" });
      assert(await page.isVisible("#arrangeBar"));
      await page.click(button("new"));
      await page.click(button("sidebar"));
      assert.equal((await order())[0], "new");
      await page.locator(button("new")).focus();
      await page.keyboard.press("ArrowRight");
      assert.equal((await order())[1], "new");
      for (const width of [820, 900, 1180, 1512]) {
        await page.setViewportSize({ width, height: 790 });
        const bounds = await page.evaluate(() => {
          const r = (s) => document.querySelector(s)?.getBoundingClientRect();
          return [
            r("#address").right,
            r("#right").left,
            r("#right").right,
            r("#caption")?.bottom <= r("#right").top
              ? innerWidth
              : r("#caption")?.left || innerWidth,
            r("#left").right,
            r("#address").left,
          ];
        });
        assert(
          bounds[0] <= bounds[1] + 1 &&
            bounds[2] <= bounds[3] + 1 &&
            bounds[4] <= bounds[5] + 1,
          JSON.stringify([os, width, bounds]),
        );
      }
      await page.click("#resetTools");
      assert.deepEqual(await order(), initial);
      await page.click("#doneTools");
      assert(!(await page.isVisible("#arrangeBar")));
      await page.hover(button("back"));
      await page.waitForSelector("#left.glint");
      if (process.env.PREVIEW)
        await page.screenshot({
          path: "../update/" + os + ".png",
          clip: { x: 0, y: 0, width: 1512, height: 130 },
        });
      await page.evaluate(() => {
        p.solid = true;
        theme();
      });
      assert.equal(
        await page.evaluate(() =>
          document.documentElement.classList.contains("liquid"),
        ),
        false,
      );
      await page.evaluate(() =>
        settings(
          groups.findIndex((rows) =>
            rows.some((row) => row[0] === "toolbarOrder"),
          ),
        ),
      );
      await page.click("[data-act=arrangeTools]");
      assert(await page.isVisible("#arrangeBar"));
      await page.keyboard.press("Escape");
      assert(!(await page.isVisible("#arrangeBar")));
      assert.deepEqual(errors, []);
      console.log(
        os,
        "drag, keyboard, reset, status, restore, glass, layout checks passed.",
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
