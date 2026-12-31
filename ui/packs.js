// Only the embedded shell can request packs. Rust serves a fixed allowlist
// of built-in assets, with no arbitrary paths or dynamically evaluated input.
const brands = __CORE_BRANDS__;
let localeMap = new Map();
const LanternPacks = (window.LanternPacks = (() => {
  const pending = new Set(),
    loaded = new Set(),
    languages = new Map();
  const optional = new Set(__EXTRA_BRANDS__);
  let drawCoast, report;
  function request(name) {
    if (pending.has(name) || loaded.has(name)) return;
    pending.add(name);
    send("module", name);
  }
  function receive(name, data) {
    if (!pending.delete(name)) return;
    loaded.add(name);
    if (name === "coast") {
      drawCoast = data.renderCoast;
      report = data.updateReport;
      if (!current.url && safariHomeActive()) start();
    } else if (name === "catalog") {
      Object.assign(brands, data);
      if ($("#markFilter")) refreshMark();
      if (!current.url) start();
      if (side) libraryItems(true);
      for (const [tab, node] of tabNodes) if (tab.url) node.source = null;
      updateBar();
    } else {
      const code = name.slice(5);
      languages.set(code, new Map(data));
      if (code !== document.documentElement.lang) return;
      localizeChrome();
      tabSignature = "";
      draw(true);
      if (!$("#settings").hidden) rows();
      if (side) library();
    }
  }
  return {
    count: Object.keys(brands).length + optional.size,
    brand(key) {
      if (optional.has(key) && !Object.hasOwn(brands, key)) request("catalog");
    },
    request,
    receive,
    languages,
    coast(cards) {
      if (drawCoast) return drawCoast(cards);
      request("coast");
    },
    report() {
      report?.();
    },
  };
})());
function renderCoast(cards) {
  return LanternPacks.coast(cards);
}
function updateReport() {
  LanternPacks.report();
}
function setLocale(choice) {
  const code =
    choice === "auto"
      ? (navigator.languages || [navigator.language])
          .map((s) => s.split("-")[0])
          .find((k) => Object.hasOwn(locales, k)) || "en"
      : choice;
  document.documentElement.lang = code;
  localeMap = LanternPacks.languages.get(code) || new Map();
  if (code !== "en" && !LanternPacks.languages.has(code))
    LanternPacks.request("lang-" + code);
}
function tr(label) {
  return localeMap.get(label) || label;
}
