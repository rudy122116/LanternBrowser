# Lantern 4.3.0

A desktop browser by **Rudy12**. Lantern uses Rust, Tao and Wry with a local HTML, TypeScript, JavaScript and CSS interface. Windows uses WebView2 and macOS uses WebKit.

## 4.3.0 · Start Page and controls

Select **Customize** on the Start Page. Drag a section or use its up and down buttons. Switch the header, search, favorites, tab sets, widgets and frequent sites on or off. Data stays in your profile when a section is hidden. Saved sets and frequent sites appear when there is content. The old preset page designs have been removed.

Choose **Settings → Home editor** to set page width, top and section spacing, heading position, heading and clock sizes, search width and height, titles and column counts. Smaller windows reduce columns as necessary. Explicit left, center and right widget placement takes precedence over automatic columns. You can save up to eight personal setups. Edit individual widgets under **Settings → Widgets**, and adjust the wallpaper, favorite icons and clock under their existing settings.

Range controls use a slim track, a compact thumb and a larger click area. Drag to preview, or use the arrow keys for fine adjustments. Changes are committed on release.

## Independent Private Web

Choose **Settings → Search → Search engine → Lantern Private Web (Alpha)**. Search from the address bar or Start Page. The full tab shows the result count, categories, index status and a field for refining the search. Try `rust programming`, `site:nasa.gov mars` or `"solar system" -universe`. Open a result to visit its website. Use Start Page to clear the results.

Lantern builds its own small web index from 213 bundled links plus up to 80 entries per source from 28 configured public feeds. It ranks titles, domains, categories and descriptions on your computer. Exact phrases, prefix matching, common typos, accents and a few English and Polish synonyms are supported. Coverage is limited. Missing pages or recent events may yield no matches. Lantern does not ask a third-party search engine to fill gaps.

**What leaves your computer.** Queries remain in the open tab. Private Web skips remote suggestions, search shortcuts and query history. When selected, the daily refresh and the manual Refresh index button request a fixed set of public feeds over HTTPS, independently of what you type. Publishers see the connection’s IP address and the generic feed reader user agent. Expand About updates for the publisher list. Opening a result makes an ordinary website connection. Your other browser features, including update checks and wallpapers, retain their own network settings.

Turn **Refresh Lantern’s web index daily** off for manual updates only. Public headlines are cached in the profile’s `public-index-v1.json`. Unavailable sources retain their previous entries. Incognito windows and site apps use only the bundled links. Former Lantern Local users move to Private Web with auto-refresh off. Other provider choices are preserved, including DuckDuckGo as a separate option.

**Search categories.** Try `headphones` in Shopping, `photos` in Photos or `blender` in Videos. News, Maps and Books are also available. Filters only show matches in the current index. Shopping links go to product or catalog pages without live price comparisons. Video results link to the publisher. Three bundled photo results have offline WebP previews derived from the Alpine, Aurora and Arc Unsplash wallpapers. All other results are text links so the search page does not load external previews.

### Add more websites

The optional **tools/web_index.py** utility uses Python 3.11 or later with no third-party packages. It indexes public sites you specify. Only use sites that allow indexing. The command below illustrates the syntax with a documentation domain. Replace the URL with the direct HTTPS starting page for your publisher.

```sh
python3 tools/web_index.py https://example.org/ --limit 25 --output my-index.json
```

On Windows use `py -3` in place of `python3`. Multiple starting URLs are supported. The utility checks robots.txt, stays on each specified host, waits at least two seconds between page requests and skips redirects, query strings and non-HTML pages. It reads titles and descriptions, and uses Open Graph metadata to distinguish products, images, videos, books and articles. Use `--kind Shopping`, for instance, to classify a single-purpose catalog. The selected hosts see the indexer's IP address and requested paths. The indexer never reads Lantern settings or your search terms.

On a Private Web results page choose **More websites → Open index…**. Opening another file replaces the previous addition. The pack remains in memory until you remove it, switch engines or close the window. Only import trusted files. Pack contents can include misleading links, so check the displayed domains. Incognito and site apps skip imports. A pack is a UTF-8 JSON object with `format` set to `lantern-index-1` and a `pages` array of `[HTTPS URL, title, description, category]` rows. The limits are 8 MiB and 10,000 rows. Run `python3 -B tests/indexer_test.py` for offline crawler tests.

The automated tests use feed fixtures and offline browser sessions. Live feed availability and native desktop installation still need testing.

## 3.10.0 · Profiles and site apps

Open **Settings → Profiles & Apps** or the three-dot menu. Your existing data stays in **Default**. Name a new profile, select **Create profile**, then **Open**. Each profile gets a separate window, settings file, bookmarks, history, session and website data store. You can rename the current named profile. One regular window per profile can write settings at a time. If it is already open, switch windows in the OS. Use a separate OS account to protect files from other people on the same computer. Download folders are shared by default.

Named profiles require Windows or macOS 14 and later on the supported desktop builds. On older Macs, Default and incognito are still available. A profile starts with fresh settings. Close all profiles and site apps before installing another update.

Open an HTTPS page and choose **… → Install site as app…**. Review the displayed launch address and name, then click **Install app**. The address retains the page path and drops the query and fragment to avoid saving temporary tokens. Check the path for sensitive information. A page that depends on a query or hash may open at a different route.

Launch an installed site from **Profiles & Apps**, the Windows Start menu under Lantern/Apps or **~/Applications/Lantern Apps** on a Mac. Install Lantern itself first so launchers have a stable target. A system policy may block shortcut creation. If so, use **Open** in Lantern. Click the app name to return to its saved address. Site apps are compact browser windows with a visible address. They share cookies with the installing profile. They require a network connection unless the site itself supports offline use. Settings and tabs in an app window do not replace the main session. Choose **Remove** and then **Confirm** to remove a launcher while keeping website data.

**Settings → Security → Enhanced fingerprint protection** restricts access to device lists, CPU and memory hints, high-entropy client hints, screen details and selected graphics and audio APIs. It overrides the standard fingerprint preference. Save work before toggling because pages reload. Games, editors and conferencing tools may need this setting off. Protection is best effort in website frames and does not change your IP address, guarantee anonymity or disguise the operating system. Restart running site apps to pick up changed profile preferences.

Building this version requires Rust 1.89 or later for profile file locking. The packaged apps and OS shortcuts need native smoke testing.

## 3.9.3 · Setup recovery and in-app updates

Close all Lantern windows, including private windows, and run the 4.3.0 installer once. If a previous setup failed, exit it first. On Windows, Setup waits for locked browser files, recovers missing binaries from previous backups and offers Retry with a filename. It does not force other processes to quit. The terms screen and normal OS warnings remain.

For later releases, go to **Settings → About Lantern**. Startup checks are on by default for new profiles. Existing preferences are preserved. Save any unsaved forms, finish downloads and choose **Update & close**. Lantern downloads to a new temporary directory and checks the file size and SHA-256 against the [stable manifest](https://github.com/rudy122116/LanternBrowser/blob/main/updates/stable.json) before opening Setup on Windows or the disk image on macOS. If the launcher reports failure Lantern stays open. On success, Lantern closes and the temporary files remain available to the OS installer. Finish Setup or drag the Mac app into Applications. Other open Lantern processes may need to be closed separately.

## 3.9.2 · Search Tabs and player filtering

Search Tabs stays above the website. Filter by title or address, use ↑ or ↓ to move through matches and Enter to switch. Escape or another click on the overview button closes the panel. Results reuse existing rows as you type.

The YouTube helper now checks known player fields without a second full scan of ordinary parsed JSON, shares work between text response accessors and ignores unrelated progress updates. Added embedded-player rules and sponsored card selectors. Normal video and audio requests remain eligible for playback. Blocking depends on the ad format. The request cache can reuse exact path decisions for up to eight hosts with 32 paths each, separately from host-wide decisions. See [performance checks](BENCHMARKS.md).

## 3.9.1 · Toolbar panels

Open Downloads, the three-dot menu, Website appearance or Privacy Report while browsing. The website stays visible. Bookmarks still use a sidebar. On Windows the toolbar draws the actual panel through a cutout in the website window. The download icon shows combined progress or a moving indicator when the total size is unknown.

## 3.9.0 · Updates, site scripts and performance

Version 3.9.0 introduced GitHub update checks. Versions 3.9.0 through 3.9.2 save the file to Downloads and require a manual launch. An enabled startup check runs once ten seconds after launch. Private windows do not check. GitHub receives the network request including your IP address. Lantern sends no history or profile data. The manifest and packages share the same repository, so the checksum does not authenticate the publisher independently.

**Settings → Security → Disable website JavaScript** changes the web engine's script policy for website tabs. Save your work first. Switching it rebuilds loaded website views, resets their back history and can lose unsaved forms. Close separate sign-in windows before changing the setting. Scripts that power Lantern's own controls are separate. Many websites require JavaScript for forms, media or sign-in.

The request matcher now remembers up to 256 host decisions per ruleset, without caching path-dependent decisions. Large dark-mode updates share frame work. Ordinary clicks no longer pass through the native message bridge unless a popup or split view needs them. For the release workflow, see [PUBLISHING.md](PUBLISHING.md).

## Sign-in windows in 3.8.2

Sites can now open a native window from a click for a sign-in or other interactive flow. Lantern leaves the original request and the return channel to the engine. A site may intentionally remove its opener. The engine can also deny a request after user activation expires. Automatic popups remain blocked.

The initial destination check allows HTTPS, local development on loopback and blank windows reserved during a click. A blank window might subsequently navigate elsewhere. A user click does not establish that the destination is trustworthy. Native popup windows do not have Lantern’s full tab toolbar or guaranteed per-tab filtering after opening. Some platforms may require manually closing the window after a successful return. Providers can refuse embedded browser engines. See [Google's OAuth policy](https://developers.google.com/identity/protocols/oauth2/policies). No identity-provider or user-agent overrides are applied by this fix.

Run `node tests/popup-local.cjs` and open the printed loopback address in Lantern. Test both controls. Each should open a second window. Press Return in that window and verify the first tab reports success. Stop the local test with Ctrl+C. This test uses two different local origins, with no passwords or external requests. The automated test in `tests/popup.cjs` uses intercepted test origins in Chromium and the production content script. Native installation and real provider login require verification on the target operating system.

## Popup placement in 3.8.1

Downloads opens directly beneath its toolbar button. The search dropdown tracks the width and position of the search field. Both can overlap the tab strip.

## Search and downloads in 3.8.0

Open **Settings → Search**. These options work in the address bar and the optional Start Page search field.

- **Search suggestions** starts on. It matches open tabs and bookmarks locally. Choose an open tab to switch to it. When nothing matches, the search row shows the engine that will receive your query.
- **Online suggestions** starts off. If you also enable search suggestions, Lantern sends eligible partial searches to DuckDuckGo after a 220 ms pause, when using an external provider. DuckDuckGo can see the text sent and your IP address. Leave this off for sensitive searches. Only short phrases containing letters, digits, spaces, apostrophes or hyphens qualify. The service can be unavailable. Local matches and normal search still work.
- **Show previous searches** starts off and works independently of live suggestions. With history enabled, it saves up to 20 distinct submitted searches locally, beginning when you turn it on. It does not import old visits. Focus the address bar to see recent searches or type to narrow them down. Use the × beside one to forget it. Turning the switch off clears this list. Previous searches and online suggestions are unavailable in private windows.

Use ↑ and ↓ to choose an entry, Enter to open it and Esc to dismiss. With nothing selected, Enter submits what you typed. **To hide the whole dropdown**, switch off Search suggestions and Show previous searches. The separate history and session features can still retain search results as visited URLs. Clearing the search list alone does not remove those URLs.

Click **Downloads** or use **Ctrl+J** on Windows or **⌘J** on macOS. A floating card follows the toolbar button, keeps the page at its original width and scrolls internally for long lists. Click the button again, click outside or use Esc to close. Live transfer progress requires WebView2. Bookmarks slide in from the left. Both panels respect reduced motion and the Instant animation setting.

### Implementation and verification

The Start Page draws these menus directly. When a website is visible, the shell sends the menu to a temporary native sibling WebView so the page can remain visible. The view returns only a render number and button index to the shell. A response for an old panel cannot activate a new one. See `src-tauri/src/flyout.rs`, `panel.html` and `suggest.rs`.

`node tests/search.cjs` runs offline against the production shell and the panel template. It simulates replies from the suggestion service and the native bridge. For native testing, check the address bar over a real webpage and both fields on the Start Page, move Downloads to each side of the toolbar, try resizing during a download, and verify that the search list survives a normal relaunch and stays out of private windows. The packaged builds were cross-compiled on Linux. Native installation, window stacking and focus still need verification on Windows and macOS.

## Moving toolbar buttons

Drag a button onto another button. Inside one group, this reorders the buttons. Between groups, the two buttons trade places. The 13 action buttons can move between the left group, either side of the address field and the right group. The search field, tab strip and system window controls stay anchored.

Right-click the toolbar or open **Settings → Icons & Toolbar → Customize toolbar** for arrangement mode. Choose two buttons to move one onto the other, or focus a button and press the left or right arrow. **Restore default** brings back the original order. Press Escape or Done to leave. Changes save immediately in a normal window. An incognito window inherits the normal layout and keeps changes only for its lifetime.

## Installing on macOS

Use the separate `Lantern-4.3.0-universal.dmg` on macOS 12 or later. Open the image in Finder, drag Lantern into Applications, eject the disk image and launch Lantern from Applications. It contains both arm64 and x86_64 code. No developer tools are needed to copy the app.

This is an ad hoc signed development build. It has no Developer ID identity or Apple notarization. Gatekeeper may block opening it. For additional information, see [Apple’s guidance for downloaded apps](https://support.apple.com/en-us/102445). A local build from the supplied source is another option.

DMG SHA-256

```text
d1da85727a017f11e3726da9eecffd2a208691e7545379222d7dbe1f0ea612ac
```

## Installing on Windows

Close all Lantern windows before updating. For Windows x64, run `Lantern-Setup-4.3.0-x64.exe`, read the terms to the end and check the agreement box. Setup adds Start menu shortcuts under your Windows account and keeps the existing profile. The installer is unsigned. It checks for [Microsoft WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and does not change the default browser. A source build is optional.

Installer SHA-256

```text
ccbc1e2ab5daeaca0fe3bf7c2712aafcd9f9cdfc3c091cb2a3196fb1d394a737
```

## Windows startup repair carried over from 3.6.1

If the previous installation closed before a window appeared, exit any source build and install this version over it. Launch Lantern from the Start menu. Keep the existing profile. No Rust or Node.js installation is needed to run the installed browser.

The earlier cross-compiled executable contained 65 unreachable entries in its Windows import address table. The corrected x64 package uses GNU MinGW-w64 dlltool with the GNU linker. Its 266 entries are covered by import descriptors. The Windows source build uses MSVC and the static WebView2 loader. The cross-compiled package ships the matching x64 WebView2 loader DLL alongside the application. Both use the installed Evergreen Runtime.

Before packaging, the installer build runs `tools/check-windows.cjs` to validate the executable architecture, import table coverage and WebView2 loader mode. For an independent check, run `node tools/check-windows.cjs path/to/Lantern.exe` from the shared source root. These structural checks cannot verify a live Windows session.

## Building from the archive

Extract the entire archive and open a terminal in **Lantern**, the folder containing `package.json`. Both platforms use that same source folder. Keep the platform subfolders inside it. Install [stable Rust](https://rustup.rs/) and [Node.js LTS](https://nodejs.org/). First builds need internet access. Generated assets are included so the launchers can also build a pristine archive without Node.js.

### Windows x64

Install Visual Studio Build Tools with Desktop development with C++ and the Windows SDK. Use the x64 MSVC Rust toolchain. Install [NSIS 3](https://nsis.sourceforge.io/Download) for installer builds.

```powershell
npm.cmd ci
npm.cmd start
```

After closing the development window, build the release installer with the following command.

```powershell
npm.cmd run installer
```

The installer lands in `dist`. Alternatively, `Windows/Launch-Lantern.cmd` builds the release executable once and then launches the existing copy. Run `npm.cmd run build` after source edits to refresh that copy.

### macOS

Install Xcode Command Line Tools with `xcode-select --install` if needed. From the extracted Lantern folder run

```sh
npm ci
npm run assets
bash MacOS/Launch-Lantern.command --build-only
open MacOS/Lantern.app
```

This creates a local, ad hoc signed app for the Mac running the build. The source archive contains code. Download the separate DMG for a universal binary. The launcher reuses a built app on subsequent runs. For a rebuild, use `--rebuild`. The launcher keeps the previous build in `MacOS/Lantern.app.previous`. Move the backup aside before another rebuild.

### Rebuilding the universal disk image on a Mac

From the same source root, run

```sh
bash MacOS/Build-DMG.command
```

The script compiles both targets, joins them with lipo, applies an ad hoc signature and creates an HFS+ image with an Applications link using hdiutil. The result appears under `dist/`. The provided image was cross-built on Linux using the same two target architectures and checked by extracting every bundle file. The build host could not run native Finder, Gatekeeper or Windows sessions. The ad hoc bundle has no CMS certificate signature. The standalone verifier reported empty CMS fields. Both code directories, their SHA-256 page digests, the plist and signed resource hashes were independently checked.

## Performance changes inherited from 3.6.0

- A startup worker reads the local profile, prepares the rules, and checks for a local wallpaper. The shell can appear while that work runs. Navigation and profile writes wait for initialization. If reading the profile fails, the original state file is left intact.
- A per-profile binary index covers the active rules. A SHA-256 key incorporates all three bundled lists, build version, OS, filter options, custom rules and downloaded data. A stale, damaged or oversized index falls back to recompilation. An incognito window never writes the index. WebKit has a separate platform rule compilation step.
- Brand icons beyond the basic set and non-English dictionaries load on demand. The privacy and content scripts run at document start in website views, outside the shell. Local release assets are bundled and minified with esbuild.
- The Haven preview loads first. Depending on the viewport and screen density, a worker supplies medium or full WebP art. The original JPEG is kept as source artwork.
- History, favorites and the reading list render a moving window of rows. Search bursts, scroll, resize and slider updates are coalesced. The writer merges saves with individual visits and sends explicit resets when history is cleared. Windows transfer messages omit repeated names and unchanged counters.
- New profiles unload eligible background pages after 15 minutes. Existing preferences are respected. Pinned pages, the visible split pair, detected edits, active media and sites in Always awake are protected. Unloading pauses during tracked downloads. A discarded tab reloads its URL on selection and can lose transient page state. Change these options under Performance.
- The release profile uses ThinLTO, one codegen unit, optimization level 3 and stripped symbols. VS Code gives rust-analyzer a separate Cargo target directory.

See [BENCHMARKS.md](BENCHMARKS.md) for the 3.6.0 measurements, reproduction steps, tradeoffs and the limits of the test environment.

## Source and testing

- `src-tauri/` holds one shared Rust crate. Windows and WebKit request filters are selected by platform. The project uses Wry directly, so use Cargo or the provided npm scripts.
- `frontend/model.ts` compiles to `ui/model.js`. Edit the sources in `ui/` and `frontend/`, then run `npm run assets` before using Cargo directly. The npm build, start, test and installer paths regenerate release assets automatically.
- `ui/packed/` contains generated assets. The Rust build script embeds only supported module names. A release build contains everything needed for offline shell startup.
- `Windows/installer/` contains the installer, terms flow and third-party notices. `MacOS/mac/` provides the app icon and bundle metadata. Both launchers use the shared root.
- `npm test` runs the model, installer and Rust suites. `npm run test:ui` runs offline Chromium checks. For UI and benchmark tests, install Chrome or set `CHROME_PATH` to a Chromium executable.

## Desktop checks before publishing

1. Test a new profile, then upgrade a profile with saved tabs, custom filters and a local wallpaper. Confirm first launch, relaunch, maximize, minimize, restore and scaling changes.
2. Test the Windows installer with and without WebView2. Check the scroll gate, Start menu, shortcuts and uninstall. On macOS, check the Dock, traffic lights, menu bar and app rebuild.
3. Play media, edit a form and pin a tab. Check that eligible idle tabs unload and protected tabs remain available. Test download progress, cancel, complete and reopen with a known safe file.
4. Test history search, deletion, reset and restart. Try a non-English UI, switch to Graphite, open the icon picker and test private browsing with an isolated profile.

## How to use it

| Action | Default shortcut |
| --- | --- |
| Downloads | Cmd/Ctrl + J |
| Focus the address bar | Cmd/Ctrl + L |
| New tab | Cmd/Ctrl + T |
| Close tab | Cmd/Ctrl + W |
| Settings | Cmd/Ctrl + , |
| Add or remove favorite | Cmd/Ctrl + D |
| Reopen a closed site | Cmd/Ctrl + Shift + T |
| Translate through Google | Cmd/Ctrl + Shift + E |
| Search open tabs | Cmd/Ctrl + Shift + A |
| Next or previous tab | Ctrl + Tab or Ctrl + Shift + Tab |
| Select a tab | Ctrl + 1 through 8, or Ctrl + 9 for the last tab |
| Bookmarks and history sidebar | Cmd/Ctrl + Shift + S |
| Reload | Cmd/Ctrl + R |

Change shortcuts under Advanced & Keys. The moon controls website colors independently of the shell theme. The shield allows ads on the current hostname. The bookmark button opens or closes the library. Use the sidebar or Command/Ctrl + D to save or remove the current page. Use the bottom-right sliders to change Start Page sections or wallpaper. Right-click a page background to translate. Shift plus right-click requests the original system menu. OS shortcuts, cross-origin frames and page scripts can take precedence.

## Runtime design

1. main.rs embeds the HTML, CSS and scripts at compile time. Only the local shell receives the Chrome message handler. Remote tabs have a separate message path with a per-view random prefix. Rust checks active tab identity for user actions and verifies reported tracker domains. The browser reads the page address from the native view and uses navigation events for same-document changes.
2. window.rs uses a native title bar and sidebar vibrancy material on macOS, keeps an opaque backing surface on Windows, and uses a GtkFixed container on Linux. The active view and its optional split partner are visible. Settings and menus temporarily hide the website layer so it cannot cover shell controls. Sidebar and tab bar changes resize the view.
3. ui/shell.js renders chrome, tabs, Start Page and Settings. ui/runtime.js handles page unloading and display controls. ui/web.js indexes public pages and renders full-tab results. ui/home.js manages layouts, named setups, gallery artwork, widget logic and the filter checker. frontend/model.ts defines preferences, address parsing, search and translation. ui/content.js handles page shortcuts, the context menu, dynamic color changes, cosmetic selectors and request hooks. Native dark declarations take precedence. Cross-origin stylesheets, closed shadow roots and restrictive page policies can limit these changes.
4. settings.rs writes JSON through temporary files in the OS configuration directory returned by ProjectDirs for org/Lantern/Lantern. The state file contains preferences, bookmarks, a configurable 10–1,000 visits, counters, seven days of aggregate block counts, widget data, Home setups and optional session URLs. Uploaded backgrounds use wallpaper.json. filters.json caches the downloaded lists. Website data uses the engine's storage facilities. Tabs share a browser profile, cookies and site storage. Separate views do not guarantee separate OS processes.
5. The local rule parser accepts domain anchors such as `||example.org^`, exception anchors such as `@@||cdn.example.org^`, plain hostnames, single-host hosts-file entries, literal path prefixes such as `||site.example/ads/`, generic cosmetic rules such as `##.ad-container`, site-specific selectors such as `news.example##.sponsor` and matching hiding exceptions such as `news.example#@#.sponsor`. Unsupported syntax is skipped. This includes wildcards, regular expressions, rule options, scriptlets and complex selectors. This is a subset of EasyList syntax. The parser caps each hostname set at 160,000, path lines at 20,000 and selector lines at 12,000. Only subscribe to lists you trust. Custom text lists must use direct HTTPS URLs, no redirects and a combined size under 12 MB. Lists refresh at startup and when edited. Strict adds analytics hosts that may affect sites.
6. WebKit compiles URL rules asynchronously through WKContentRuleListStore or WebKitUserContentFilterStore. WebKit output includes up to 40,000 hosts per action and 5,000 path rules. If compilation fails, Lantern keeps the previous compiled rules where available. Changes can leave a brief interval before compilation completes. WebView2 handles resource requests directly. The Rust navigation check and page hooks supplement these filters. Windows checks the WebView2 user gesture flag. WebKit requires a user gesture through its preferences. Unclaimed target=_blank links can still create tabs.

## Privacy and platform limits

- The default gradient and local brand icons make no background photo requests. Opening the gallery can fetch thumbnails from images.unsplash.com unless you disable online wallpaper requests in Security. Selecting a photo loads a 2400-pixel-wide Unsplash URL over a fallback gradient. The photo IDs are in ui/shell.js. Local PNG, JPEG and WebP files up to 5 MB are supported.
- Translating sends the destination URL to Google. The optional query and fragment removal setting limits what is sent. Avoid translating confidential links. The language prompt uses the document language attribute locally. Search queries go to the configured provider. Custom lists disclose requests to the configured hosts.
- Counts include blocked popups, navigation denials, observed page requests and WebView2 interceptions. WebKit does not report every compiled-rule hit to this implementation. Totals can undercount and are not an audit log. Counters are batched briefly before saving.
- Most settings apply after a control is committed. Fingerprint changes require a new website tab. Hardware acceleration is adjustable only on Linux. macOS and Windows use engine defaults and show the control disabled. DNS is delegated to the platform. Changing the User-Agent rebuilds website views and loses unsaved forms and back stacks. Download handling depends on engine support. Use an existing absolute folder. Existing filenames are declined. Settings export writes to that directory, and import changes preferences only.
- Clearing browsing data closes website tabs and asks the web engine to delete stored data. Completion can be asynchronous. It also clears Lantern history and saved session URLs. Preferences, downloads, bookmarks and counters remain.
- The normal profile uses local plaintext JSON. Incognito uses a separate temporary profile and skips normal history and session saves. Downloaded files remain on disk. Private browsing does not hide traffic from network operators or sites, and crashes can leave temporary files behind. Test with non-sensitive data. This build has no independent security audit.
- Downloads are streamed to disk by the web engine. Rust tracks status and metadata, without scanning the download directory or reading file bodies. The engine controls its own buffer sizes. Remote filter imports are capped and buffered. Parsed rules and preferences still require memory.

## Using Lantern as a base

You may use Lantern and develop your own browser privately. To publish a browser or source fork, make meaningful changes to most of its user-facing features and overall design, give it distinct branding, credit Rudy12 in About and in the documentation, and describe your changes. A renamed or recolored copy does not qualify. Unchanged redistribution needs separate written permission. Read [LICENSE.txt](LICENSE.txt) for the full terms, including third-party exceptions.


The original Lantern video helper was informed by [uBlock Origin](https://github.com/gorhill/uBlock) and [uAssets](https://github.com/uBlockOrigin/uAssets). No upstream extension or scriptlet is redistributed. Site changes can affect filtering. See [ThirdParty.txt](Windows/installer/ThirdParty.txt) for bundled component notices.

## References and credits

The bundled `src-tauri/src/adaway.txt` adapts the [AdAway default blocklist](https://github.com/AdAway/adaway.github.io/blob/master/hosts.txt) by Kicelo, Dominik Schuermann and [contributors](https://github.com/AdAway/adaway.github.io/commits/master), distributed under [Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/). Lantern extracts and normalizes hostnames, strips local mappings and duplicate descendants and applies suffix matching. The file retains source and license information. No remote update is needed for this bundled copy.

See Microsoft's [WebView2 request filtering interface](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2_22) and [MDN on fingerprinting](https://developer.mozilla.org/en-US/docs/Glossary/Fingerprinting).


Haven was generated for Lantern. The remaining new backgrounds are CSS gradients. The API references are [Wry 0.53.5](https://docs.rs/wry/0.53.5/wry/struct.WebViewBuilder.html) and [WebKit content blockers](https://webkit.org/blog/3476/content-blockers-first-look/). The 63 local brand paths are from [Simple Icons 13.21.0](https://github.com/simple-icons/simple-icons/tree/13.21.0) under CC0. Trademarks belong to their respective owners. Remote photography is served by [Unsplash](https://unsplash.com/).


## Settings references

- [Mozilla — Tab preferences and settings](https://support.mozilla.org/en-US/kb/tab-preferences-and-settings)
- [Mozilla — Firefox settings panels](https://support.mozilla.org/en-US/kb/firefox-options-preferences-and-settings)
- [Google — Chrome performance and site exceptions](https://support.google.com/chrome/answer/12929150)
- [Google — Zoom and reading options](https://support.google.com/chrome/answer/96810)
