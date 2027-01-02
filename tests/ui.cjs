const { spawnSync } = require("node:child_process");
const path = require("node:path");
for (const [file, packed] of [
  ["production", true],
  ["search", true],
  ["local", true],
  ["private-web", true],
  ["overlays", true],
  ["profiles", true],
  ["popup", true],
  ["updates", true],
  ["toolbar", true],
  ["player", true],
  ["privacy", true],
  ["update", false],
  ["shell", false],
]) {
  const env = { ...process.env };
  if (packed) env.PACKED = "1";
  else delete env.PACKED;
  const p = spawnSync(process.execPath, [path.join(__dirname, file + ".cjs")], {
    env,
    stdio: "inherit",
  });
  if (p.error) throw p.error;
  if (p.status !== 0) process.exit(p.status || 1);
}
