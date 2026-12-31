// Exercise the production link interceptor in a real browser. The two
// origins are local fixtures, never real accounts or external services.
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
    for (const mode of ["native", "hybrid"]) {
      const ctx = await browser.newContext();
      ctx.setDefaultTimeout(5000);
      await ctx.route("**/*", (route) => {
        const u = new URL(route.request().url());
        if (u.origin === "https://provider.test")
          return route.fulfill({
            contentType: "text/html",
            body: `<button onclick="opener.postMessage('complete','https://shop.test');window.close()">Return</button>`,
          });
        if (u.origin !== "https://shop.test") return route.abort();
        return route.fulfill({
          contentType: "text/html",
          body: `
<a target="_blank" id="sdk" href="/fallback">Login</a>
<button id="delayed">Reserve window</button>
<a target="_blank" id="ordinary" href="/info">Information</a>
<script>
document.addEventListener("click", e=>{
 if(e.target.id!=="sdk")return;
 e.preventDefault();
 window.open("https://provider.test/auth","auth","width=450,height=600");
});
document.getElementById("delayed").onclick=()=>{
 const child=window.open("","auth");
 setTimeout(()=>child.location="https://provider.test/auth",50);
};
window.results=0;
window.onmessage=e=>{if(e.origin==="https://provider.test"&&e.data==="complete")window.results++};
</script>`,
        });
      });
      const page = await ctx.newPage();
      await page.addInitScript({
        content:
          "window.events=[];window.ipc={postMessage:s=>events.push(s)};" +
          fs
            .readFileSync("ui/packed/content.js", "utf8")
            .replaceAll("__NETWORK_MODE__", mode)
            .replaceAll("__PLAYER_SITES__", "")
            .replaceAll("__CHANNEL__", ""),
      });
      await page.goto("https://shop.test/");
      let n = 0;
      for (const selector of ["#sdk", "#delayed"]) {
        const [child] = await Promise.all([
          page.waitForEvent("popup"),
          page.click(selector),
        ]);
        await child.waitForURL("https://provider.test/auth");
        assert(await child.evaluate(() => !!window.opener));
        await Promise.all([child.waitForEvent("close"), child.click("button")]);
        await page.waitForFunction((count) => window.results === count, ++n);
        assert.equal(page.url(), "https://shop.test/");
      }
      await page.click("#ordinary");
      await page.click("#ordinary", { button: "middle" });
      const links = await page.evaluate(() =>
        events
          .map((s) => JSON.parse(s))
          .filter(([name]) => ["link", "background"].includes(name)),
      );
      assert.deepEqual(links, [
        ["link", "https://shop.test/info"],
        ["background", "https://shop.test/info"],
      ]);
      await ctx.close();
    }
    console.log(
      "Direct and delayed popup, opener return, close, normal and middle clicks passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
