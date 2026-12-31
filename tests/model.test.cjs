const test = require("node:test");
const assert = require("node:assert/strict");
const { address, safeUrl, translated, defaults } = require("../ui/model.js");
test("bare names use HTTPS and localhost supports development ports", () => {
  assert.equal(address("rust-lang.org", defaults), "https://rust-lang.org/");
  assert.equal(
    address("localhost:8080/a", defaults),
    "http://localhost:8080/a",
  );
});
test("queries and custom templates encode exactly once", () => {
  assert.equal(
    address("cats & dogs", defaults),
    "https://duckduckgo.com/?q=cats%20%26%20dogs",
  );
  assert.equal(
    address("a+b", { ...defaults, engine: "Custom" }),
    "https://www.ecosia.org/search?q=a%2Bb",
  );
});
test("unsupported protocols and URL credentials stay out of search", () => {
  for (const s of [
    "javascript:alert(1)",
    "file:///tmp/x",
    "https://user:pass@example.com/",
    "data:text/html,test",
  ]) {
    assert.equal(safeUrl(s), "");
    assert.equal(address(s, defaults), "");
  }
});
test("translation preserves nested query, escapes and fragment", () => {
  const original = "https://example.com/a?name=Lea%20Park&x=3#abc";
  const result = new URL(translated(original, "pl"));
  assert.equal(result.hostname, "translate.google.com");
  assert.equal(result.searchParams.get("u"), original);
  assert.equal(result.searchParams.get("tl"), "pl");
  assert.equal(result.searchParams.get("sl"), "auto");
});
test("local search aliases route to the selected provider", () => {
  assert.equal(
    address("!gh Rust book", defaults),
    "https://github.com/search?q=Rust%20book",
  );
  assert.equal(
    address("!yt brass & glass", defaults),
    "https://www.youtube.com/results?search_query=brass%20%26%20glass",
  );
  assert.equal(
    address("!g cats", { ...defaults, searchBangs: false }),
    "https://duckduckgo.com/?q=!g%20cats",
  );
});

test("Unicode queries preserve input, URLs still reject credentials", () => {
  assert.equal(
    address("灯籠 🌎", defaults),
    "https://duckduckgo.com/?q=" + encodeURIComponent("灯籠 🌎"),
  );
  assert.equal(address("https://user:pass@example.com/", defaults), "");
  assert.equal(
    address("HTTPS://EXAMPLE.COM/", defaults),
    "https://example.com/",
  );
});
