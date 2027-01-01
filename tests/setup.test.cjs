const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..");
const script = path.join(dir, "Windows", "installer", "Lantern.nsi");
const windows = fs.existsSync(script);
const version = require("../package.json").version;

test(
  "installer checks the two Evergreen records without running the browser",
  { skip: !windows },
  () => {
    const source = fs.readFileSync(script, "utf8");
    assert.ok(source.includes('!define VERSION "' + version + '"'));
    assert.ok(source.includes("{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"));
    assert.match(
      source,
      /SetRegView 32\s+ReadRegStr \$0 HKLM .*"pv"\s+SetRegView 64/,
    );
    assert.match(source, /ReadRegStr \$0 HKCU .*"pv"/);
    assert.doesNotMatch(source, /ExecWait|--check-runtime|\$PLUGINSDIR/);
    assert.ok(source.includes("IDNO proceed"));
    assert.match(
      source,
      /Rename "\$INSTDIR\\Lantern.new" "\$INSTDIR\\Lantern.exe"/,
    );
    assert.match(
      source,
      /Rename "\$INSTDIR\\Loader.new" "\$INSTDIR\\WebView2Loader.dll"/,
    );
  },
);

test("Windows creates the WebView before using the version in diagnostics", () => {
  const rust = fs.readFileSync(path.join(dir, "src-tauri/src/main.rs"), "utf8");
  const startup = rust.slice(rust.indexOf("fn run() -> Result<()>"));
  assert.doesNotMatch(rust, /--check-runtime/);
  assert.ok(startup.indexOf("frame.build(builder)") >= 0);
  assert.ok(
    startup.indexOf("wry::webview_version()") >
      startup.indexOf("frame.build(builder)"),
  );
});

test("shared terms fit the Windows installer text control", () => {
  const doc = fs.readFileSync(path.join(dir, "LICENSE.txt"), "utf8");
  assert.match(doc, /Based on Lantern, originally created by Rudy12/);
  assert.match(doc, /Change most of the browser's user-facing features/);
  assert.match(doc, /Use your own name, logo, icons and visual identity/);
  assert.match(doc, /End of Lantern terms\.$/);
  // The Win32 edit control uses CRLF. Each FileRead must fit one NSIS string.
  assert.match(doc, /^[\r\n\x20-\x7e]+$/);
  assert.ok(doc.length < 30000 && doc.length > 2000);
  assert.ok(doc.split("\r\n").every((line) => line.length < 1000));
  assert.ok(!doc.replaceAll("\r\n", "").includes("\n"));
});

test(
  "setup requires scroll, a checked box, and an interactive install",
  { skip: !windows },
  () => {
    const setup = fs.readFileSync(script, "utf8");
    const gate = fs.readFileSync(
      path.join(dir, "Windows", "installer", "Terms.nsh"),
      "utf8",
    );
    assert.match(
      setup,
      /MUI_PAGE_WELCOME\s+Page custom TermsShow TermsLeave\s+!insertmacro MUI_PAGE_COMPONENTS/,
    );
    assert.match(setup, /\$\{Silent\}\s+SetErrorLevel 2\s+Quit/);
    assert.match(
      setup,
      /\$TermsRead != 1\s+\$\{OrIf\} \$TermsAccepted != 1\s+SetErrorLevel 2\s+Abort[\s\S]*Call CheckWebView/,
    );
    assert.match(gate, /EnableWindow \$TermsNext 0/);
    assert.match(gate, /EnableWindow \$TermsBox 0/);
    const poll = gate.split("Function TermsTick")[1].split("FunctionEnd")[0];
    assert.match(
      poll,
      /EM_GETFIRSTVISIBLELINE[\s\S]*EM_POSFROMCHAR[\s\S]*\$1 < \$TermsBottom[\s\S]*EnableWindow \$TermsBox 1/,
    );
    assert.match(
      gate,
      /TermsRead == 1[\s\S]*BST_CHECKED[\s\S]*EnableWindow \$TermsNext \$TermsAccepted/,
    );
    assert.match(
      gate,
      /WM_GETTEXTLENGTH[\s\S]*IntCmp \$1 \$2 0 termsError termsError/,
    );
    assert.ok(
      setup.includes('File "..\\..\\LICENSE.txt"') &&
        gate.includes('"..\\..\\LICENSE.txt"'),
    );
    assert.ok(setup.includes('Delete "$INSTDIR\\LICENSE.txt"'));
  },
);

test(
  "upgrades wait for locks, recover stale backups and stage before replacement",
  { skip: !windows },
  () => {
    const setup = fs.readFileSync(script, "utf8");
    const swap = setup.indexOf('Rename "$INSTDIR\\Lantern.exe"');
    assert(swap > 0);
    const pre = setup.slice(0, swap);
    for (const name of ["Lantern.exe", "WebView2Loader.dll", "Uninstall.exe"]) {
      assert(pre.includes('!insertmacro WaitWritable "' + name + '"'));
      assert(pre.includes('!insertmacro Recover "' + name + '"'));
    }
    assert(pre.includes('WriteUninstaller "$INSTDIR\\Uninstall.new"'));
    assert(setup.includes("IDRETRY retryInstall"));
    assert(setup.includes("CreateMutexW"));
    assert(!setup.includes("taskkill"));
  },
);
