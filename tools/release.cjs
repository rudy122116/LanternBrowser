// Stage packages *after* platform builds, signing and testing. Run from repo root.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const version = require("../package.json").version;
const { pipeline } = require("node:stream/promises");
const assert = require("node:assert/strict");
const names = {
  windows: "Lantern-Setup-" + version + "-x64.exe",
  macos: "Lantern-" + version + "-universal.dmg",
  source: "Lantern-" + version + ".zip",
};
async function stage() {
  const src = path.resolve(process.argv[2] || "dist");
  const root = path.join("downloads", version);
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.equal(
    JSON.parse(fs.readFileSync("package.json", "utf8")).version,
    version,
  );
  const manifest = { version },
    checks = [];
  fs.mkdirSync(root, { recursive: true });
  for (const [key, name] of Object.entries(names)) {
    const from = path.join(src, name),
      dest = path.join(root, name),
      size = fs.statSync(from).size;
    assert(size > 0 && size <= 128 * 1024 * 1024);
    const hash = crypto.createHash("sha256");
    await pipeline(fs.createReadStream(from), hash);
    const sha256 = hash.digest("hex");
    if (fs.existsSync(dest)) {
      const prior = crypto.createHash("sha256");
      await pipeline(fs.createReadStream(dest), prior);
      assert.equal(
        prior.digest("hex"),
        sha256,
        "Already published. Increase the release version.",
      );
    } else fs.copyFileSync(from, dest, fs.constants.COPYFILE_EXCL);
    manifest[key] = { size, sha256 };
    checks.push(sha256 + "  " + name);
  }
  fs.writeFileSync(path.join(root, "SHA256SUMS.txt"), checks.join("\n") + "\n");
  fs.mkdirSync("updates", { recursive: true });
  const pointer = "updates/stable.json";
  if (fs.existsSync(pointer)) {
    const current = JSON.parse(fs.readFileSync(pointer, "utf8"))
      .version.split(".")
      .map(Number);
    const first = version
      .split(".")
      .map((n, i) => Number(n) - current[i])
      .find((n) => n !== 0);
    assert(
      first === undefined || first > 0,
      "Refusing to roll back the stable channel",
    );
  }
  fs.writeFileSync(pointer, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Staged", root, "and", pointer);
}
stage().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
