// Run from the project root using node tests/popup-local.cjs. Loopback only.
const http = require("node:http");
const listen = (handler) =>
  new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      if (
        req.headers.host !== "127.0.0.1:" + server.address().port ||
        req.url !== "/"
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.end(
        '<!doctype html><meta charset="utf-8"><title>Lantern popup test</title><style>body{font:18px system-ui;max-width:38em;margin:8vh auto;padding:24px;color-scheme:light dark}button,a{font:inherit;margin:8px;display:block}</style>' +
          handler(),
      );
    });
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () =>
      resolve("http://127.0.0.1:" + server.address().port),
    );
  });
(async () => {
  const site = await listen(
    () => `
<h1>Lantern window check</h1>
<p>Use each control, then click Return in the new window. No credentials are needed.</p>
<a id="direct" href="/fallback" target="_blank">Open immediately</a>
<button id="later">Open blank first</button>
<p id="status" role="status">Waiting for a test</p>
<script>
let child,mode;
const statusLine=document.getElementById("status");
function start(blank){
  mode=blank?"Delayed":"Direct";
  child=window.open(blank?"about:blank":"${provider}/","_blank","width=480,height=540");
  statusLine.textContent=child?"Waiting for Return":"Window blocked";
  if(child&&blank)setTimeout(()=>child.location="${provider}/",150);
}
document.getElementById("direct").onclick=e=>{e.preventDefault();start(false)};
document.getElementById("later").onclick=()=>start(true);
onmessage=e=>{
  if(e.origin==="${provider}"&&e.source===child&&e.data==="returned"){
    statusLine.textContent=mode+" passed. The original tab received the result.";
  }
};
</script>`,
  );
  const provider = await listen(
    () => `
<h1>Test window</h1>
<button id="return">Return to the first tab</button>
<script>
document.getElementById("return").onclick=()=>{
 if(!window.opener){document.body.textContent="Missing opener";return}
 window.opener.postMessage("returned","${site}");
 window.close();
};
</script>`,
  );
  console.log(
    "Open this local address in Lantern",
    site + "/",
    "\nPress Ctrl+C to stop.",
  );
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
