// Preflight for Lantern's x64 release binaries, before NSIS compresses them.
// Each populated import-address slot must be reachable by following one of
// the PE import descriptors. Windows stops at the first zero in each list.
const fs = require("node:fs");
function requireValid(value, message) {
  if (!value) throw new Error(message);
}
function inspect(file) {
  const u16 = (at) => file.readUInt16LE(at);
  const u32 = (at) => file.readUInt32LE(at);
  const u64 = (at) => file.readBigUInt64LE(at);
  const pe = u32(60);
  requireValid(
    u16(0) === 0x5a4d && u32(pe) === 0x4550 && u16(pe + 4) === 0x8664,
    "Expected Windows x64 executable",
  );
  const opt = pe + 24;
  requireValid(
    u16(opt) === 0x20b && u32(opt + 108) >= 13,
    "Missing PE32+ data directories",
  );
  const first = opt + u16(pe + 20);
  const sections = Array.from({ length: u16(pe + 6) }, (_, i) => {
    const s = first + i * 40;
    return { rva: u32(s + 12), size: u32(s + 16), start: u32(s + 20) };
  });
  function offset(rva, n = 1) {
    const s = sections.find((s) => rva >= s.rva && rva + n <= s.rva + s.size);
    requireValid(
      s && s.start + rva - s.rva + n <= file.length,
      "Invalid PE section offset",
    );
    return s.start + rva - s.rva;
  }
  function text(rva) {
    const start = offset(rva),
      end = file.indexOf(0, start);
    requireValid(end > start && end - start < 4096, "Invalid PE string");
    return file.toString("ascii", start, end);
  }
  const dir = opt + 112,
    table = u32(dir + 8),
    length = u32(dir + 12);
  const iat = u32(dir + 96),
    bytes = u32(dir + 100);
  requireValid(
    bytes > 0 && bytes % 8 === 0 && length >= 20,
    "Missing Windows imports",
  );
  const slots = offset(iat, bytes),
    used = new Set(),
    dlls = new Set();
  let terminated = false;
  for (let i = 0; i + 20 <= length; i += 20) {
    const desc = offset(table + i, 20),
      dst = u32(desc + 16),
      name = u32(desc + 12),
      src = u32(desc) || dst;
    if (!dst && !name && !src) {
      terminated = true;
      break;
    }
    const dll = text(name).toLowerCase();
    dlls.add(dll);
    for (let j = 0; ; j += 8) {
      const pos = dst + j - iat;
      requireValid(
        pos >= 0 && pos + 8 <= bytes && pos % 8 === 0,
        "Import table out of bounds",
      );
      const entry = u64(offset(src + j, 8));
      requireValid(
        Boolean(entry) === Boolean(u64(slots + pos)),
        "Import lookup and address tables differ",
      );
      if (!entry) break;
      if (!(entry >> 63n)) text(Number(entry) + 2);
      used.add(pos);
    }
  }
  requireValid(terminated && used.size, "Incomplete Windows import list");
  const orphan = [];
  for (let pos = 0; pos < bytes; pos += 8) {
    if (!used.has(pos) && u64(slots + pos)) orphan.push(pos);
  }
  requireValid(
    !orphan.length,
    orphan.length +
      " unreachable Windows import slots. Refusing to package this executable.",
  );
  return { imports: used.size, dlls: [...dlls].sort() };
}
module.exports = { inspect };
if (require.main === module) {
  try {
    const [file, mode] = process.argv.slice(2);
    const info = inspect(fs.readFileSync(file));
    if (mode) {
      requireValid(
        ["static", "dynamic"].includes(mode),
        "Expected static or dynamic loader",
      );
      requireValid(
        info.dlls.includes("webview2loader.dll") === (mode === "dynamic"),
        "WebView2 loader does not match the installer",
      );
    }
    console.log("Windows x64 import check passed", info);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
