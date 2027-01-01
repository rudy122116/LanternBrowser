const fs = require("node:fs"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--disable-gpu"],
  });
  try {
    for (const [site, mode] of [
      ["www.youtube.com", "native"],
      ["m.youtube.com", "hybrid"],
      ["notyoutube.com", "hybrid"],
    ]) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // Local fixtures only. Every navigation and fetch is intercepted.
      await page.route("**/*", (route) =>
        route.fulfill(
          route.request().isNavigationRequest()
            ? {
                contentType: "text/html",
                body: '<div id="movie_player" class="ad-showing"><button hidden class="ytp-skip-ad-button">Hidden</button><button class="ytp-skip-ad-button" disabled>Skip</button></div><div class="ad">Ad</div>',
              }
            : {
                json: {
                  videoDetails: { title: "Example" },
                  streamingData: { formats: [1] },
                  playerAds: [1],
                  adPlacements: [2],
                  adSlots: [3],
                },
              },
        ),
      );
      await page.addInitScript({
        content:
          "window.ipc={postMessage(){}};" +
          fs
            .readFileSync(
              process.env.PACKED ? "ui/packed/content.js" : "ui/content.js",
              "utf8",
            )
            .replaceAll("__NETWORK_MODE__", mode)
            .replaceAll("__PLAYER_SITES__", "www.youtube.com,m.youtube.com"),
      });
      await page.goto("https://" + site + "/watch?v=x");
      const enabled = site !== "notyoutube.com";
      const early = await page.evaluate(async () => {
        window.skips = 0;
        document.querySelector("button:not([hidden])").onclick = () => skips++;
        window.ytInitialPlayerResponse = {
          adSlots: [1],
          videoDetails: { title: "A" },
        };
        const nested = JSON.parse(
          '[{"playerResponse":{"playerAds":[1],"streamingData":{"formats":[2]}}}]',
        );
        const normal = JSON.parse('{"playerAds":[4],"unrelated":true}');
        const playlist = await (
          await fetch("/youtubei/v1/playlist")
        )
          .clone()
          .json();
        const xhr = async (type) =>
          new Promise((resolve, reject) => {
            const x = new XMLHttpRequest();
            x.open("GET", "/youtubei/v1/player");
            x.responseType = type;
            x.onload = () =>
              resolve(type === "json" ? x.response : x.responseText);
            x.onerror = reject;
            x.send();
          });
        return {
          initial: window.ytInitialPlayerResponse,
          nested,
          normal,
          playlist,
          json: await xhr("json"),
          text: await xhr("text"),
        };
      });
      const reel = await page.evaluate(
        () =>
          JSON.parse(
            JSON.stringify({
              reelWatchEndpoint: {
                playerResponse: {
                  adPlacements: [1],
                  streamingData: {
                    adaptiveFormats: [
                      { mimeType: "audio/webm" },
                      { mimeType: "video/mp4" },
                    ],
                  },
                },
              },
            }),
          ).reelWatchEndpoint.playerResponse,
      );
      assert.equal(!!reel.adPlacements, !enabled);
      assert.equal(reel.streamingData.adaptiveFormats.length, 2);
      assert.equal(!!early.initial.adSlots, !enabled);
      assert.equal(early.initial.videoDetails.title, "A");
      assert.deepEqual(early.normal.playerAds, [4]);
      assert.equal(!!early.nested[0].playerResponse.playerAds, !enabled);
      assert.deepEqual(
        early.nested[0].playerResponse.streamingData.formats,
        [2],
      );
      for (const row of [early.playlist, early.json, JSON.parse(early.text)]) {
        assert.equal(!!row.adSlots, !enabled);
        assert.equal(row.videoDetails.title, "Example");
      }
      const result = await page.evaluate(async () => {
        window.setBlock = (block) =>
          window.__lanternApply({
            block,
            cosmetic: true,
            keys: {},
            rules: { css: [".ad"] },
          });
        setBlock(true);
        await new Promise(requestAnimationFrame);
        const before = skips;
        document.querySelector("button:not([hidden])").disabled = false;
        const player = await (
          await fetch("/youtubei/v1/player?key=test")
        ).json();
        const text = JSON.parse(
          await (await fetch("/youtubei/v1/player")).text(),
        );
        const other = await (await fetch("/other")).json();
        await new Promise(requestAnimationFrame);
        return { player, text, other, skips, before };
      });

      assert.equal(result.before, 0);
      assert.equal(result.skips, Number(enabled));
      assert.equal(!!result.player.adSlots, !enabled);
      assert.equal(!!result.text.playerAds, !enabled);
      assert.deepEqual(result.player.streamingData, { formats: [1] });
      assert.deepEqual(result.other.adPlacements, [2]);
      assert(
        await page.evaluate(async () => {
          setBlock(false);
          await new Promise(requestAnimationFrame);
          return (
            (await (await fetch("/youtubei/v1/player")).json()).playerAds
              .length === 1 &&
            getComputedStyle(document.querySelector(".ad")).display !== "none"
          );
        }),
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log(
      "Player fixtures passed for native, hybrid, unrelated domain and paused protection.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
