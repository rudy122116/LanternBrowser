const { test } = require("node:test");
const assert = require("node:assert/strict");
const { inspect } = require("../tools/check-windows.cjs");
// Minimal x64 image fixture with a single import descriptor and address table.
function image() {
  const bin = Buffer.alloc(1536);
  const w16 = (p, v) => bin.writeUInt16LE(v, p);
  const w32 = (p, v) => bin.writeUInt32LE(v, p);
  const pe = 0x80,
    opt = pe + 24,
    section = opt + 240;
  w16(0, 0x5a4d);
  w32(60, pe);
  w32(pe, 0x4550);
  w16(pe + 4, 0x8664);
  w16(pe + 6, 1);
  w16(pe + 20, 240);
  w16(opt, 0x20b);
  w32(opt + 108, 16);
  w32(opt + 120, 0x1000);
  w32(opt + 124, 40);
  w32(opt + 208, 0x1100);
  w32(opt + 212, 32);
  w32(section + 12, 0x1000);
  w32(section + 16, 1024);
  w32(section + 20, 0x200);
  w32(0x200, 0x1080);
  w32(0x20c, 0x1050);
  w32(0x210, 0x1100);
  bin.write("kernel32.dll", 0x250);
  w32(0x280, 0x1150);
  w32(0x300, 0x1150);
  bin.write("GetLastError", 0x352);
  return bin;
}
test("a populated import table can have empty alignment slots", () => {
  assert.deepEqual(inspect(image()), { imports: 1, dlls: ["kernel32.dll"] });
});
test("reject an import stranded after a terminator as in the 3.6.0 installer", () => {
  const file = image();
  file.writeUInt32LE(0x1150, 0x310);
  file.writeUInt32LE(0x1150, 0x290);
  assert.throws(() => inspect(file), /1 unreachable Windows import slots/);
});
test("reject mismatched thunks and truncated binaries", () => {
  const file = image();
  file.writeUInt32LE(0, 0x300);
  assert.throws(() => inspect(file), /tables differ/);
  assert.throws(() => inspect(file.subarray(0, 512)));
});
