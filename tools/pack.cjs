/* Compile deterministic local assets. Run from the project root. */
const fs = require("node:fs"),
  vm = require("node:vm"),
  esbuild = require("esbuild"),
  path = require("node:path");
process.chdir(path.join(__dirname, ".."));
const read = (f) => fs.readFileSync("ui/" + f, "utf8");
const out = "ui/packed/";
fs.mkdirSync(out, { recursive: true });
function write(f, s) {
  if (!fs.existsSync(out + f) || fs.readFileSync(out + f, "utf8") !== s)
    fs.writeFileSync(out + f, s);
}
function min(src, loader = "js", inject = false) {
  return esbuild.transformSync(src, {
    loader,
    charset: "utf8",
    target: inject ? "es2020" : ["chrome109", "safari16"],
    minifyWhitespace: true,
    minifyIdentifiers: true,
    minifySyntax: !inject,
    legalComments: "none",
  }).code;
}
function chunk(name, data) {
  write(
    name + ".js",
    min(
      "window.LanternPacks.receive(" + JSON.stringify(name) + "," + data + ");",
    ),
  );
}
const all = JSON.parse(
  read("catalog.js").split("const brands=")[1].trim().replace(/;$/, ""),
);
const base = {},
  extra = {};
for (const [id, b] of Object.entries(all))
  ([
    "apple",
    "google",
    "github",
    "wikipedia",
    "youtube",
    "reddit",
    "duckduckgo",
    "rust",
  ].includes(id)
    ? base
    : extra)[id] = b;
chunk("catalog", JSON.stringify(extra));
let coast = read("coast.js"),
  a = coast.indexOf("// Session-only"),
  b = coast.indexOf("function reportValues");
if (a < 0 || b < a) throw Error("Check coast split");
chunk(
  "coast",
  "(()=>{" +
    coast.slice(0, a) +
    coast.slice(b) +
    ";return {renderCoast,updateReport}})()",
);
const stats = coast.slice(a, b);
let rt = read("runtime.js"),
  lang = rt.indexOf("const locales ="),
  end = rt.indexOf("const localeKeys =");
if (lang < 0 || end < lang) throw Error("Check locale source");
const translations = vm.runInNewContext(
  rt.slice(lang) +
    ';Object.keys(locales).filter(k=>k!=="auto"&&k!=="en").map(k=>{setLocale(k);return [k,Array.from(localeMap)]})',
  { document: { documentElement: {} } },
);
for (const [key, entries] of translations)
  chunk("lang-" + key, JSON.stringify(entries));
let packs = read("packs.js")
  .replace("__CORE_BRANDS__", () => JSON.stringify(base))
  .replace("__EXTRA_BRANDS__", () => JSON.stringify(Object.keys(extra)));
let html = read("index.html").replace("/*STYLE*/", () =>
  min(read("style.css"), "css"),
);
let code = [
  read("model.js"),
  read("home.js"),
  rt.slice(0, end),
  stats,
  packs,
  read("tabSearch.js"),
  read("shell.js"),
]
  .join("\n;\n")
  .replace("__HAVEN__", () =>
    fs.readFileSync("ui/art/Haven-small.jpg").toString("base64"),
  );
const js = min(code);
if (/<\/script/i.test(js)) throw Error("unsafe inline script boundary");
html = html.replace(
  /<script>\/\*MODEL\*\/[\s\S]*?<\/script>\s*<\/body>/,
  () => "<script>" + js + "</script>\n</body>",
);
if (!html.includes("LanternPacks")) throw Error("shell template mismatch");
if (process.env.LANTERN_BENCH_RAW) {
  const raw = read("index.html")
    .replace("/*STYLE*/", () => read("style.css"))
    .replace(
      /<script>\/\*MODEL\*\/[\s\S]*?<\/script>\s*<\/body>/,
      () => "<script>" + code + "</script>\n</body>",
    );
  fs.mkdirSync(path.join(process.env.LANTERN_BENCH_RAW, "ui/packed"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(process.env.LANTERN_BENCH_RAW, "ui/packed/shell.html"),
    raw,
  );
}
write("shell.html", html);
for (const name of ["content", "privacy"]) {
  const text = min(read(name + ".js"), "js", true);
  for (const key of name === "privacy"
    ? ["__MODE__"]
    : ["__CHANNEL__", "__NETWORK_MODE__", "__PLAYER_SITES__"])
    if (!text.includes(key)) throw Error("lost " + key);
  write(name + ".js", text);
}
console.log(
  "Packed shell",
  Buffer.byteLength(html),
  "bytes;",
  translations.length,
  "deferred languages.",
);
