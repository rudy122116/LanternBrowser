<div align="center">
  <img src="src-tauri/icons/brand.png" alt="Lantern" width="88">
  <h1>Lantern</h1>
  <p>A privacy-focused desktop browser for Windows and macOS, built in Rust by <strong>Rudy12</strong>.</p>
  <p><a href="#downloads">Downloads</a> · <a href="CHANGELOG.md">What's new</a> · <a href="GUIDE.md">Browser guide</a> · <a href="GUIDE.md#building-from-the-archive">Build from source</a></p>
</div>

Lantern pairs a customizable toolbar and start page with the web engine already on your computer. It uses WebView2 on Windows and WebKit on macOS. Tabs can sleep in the background, and search suggestions work locally by default.

## Downloads

**Version 4.1.0** · [Verify SHA-256 checksums](downloads/4.1.0/SHA256SUMS.txt)

| Platform | Download | Installation |
| --- | --- | --- |
| Windows x64 | [Windows installer (.exe)](https://github.com/rudy122116/LanternBrowser/raw/refs/heads/main/downloads/4.1.0/Lantern-Setup-4.1.0-x64.exe) | Close Lantern, run Setup, then launch from Start. Requires [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/). |
| macOS 12+ · Apple silicon and Intel | [Universal disk image (.dmg)](https://github.com/rudy122116/LanternBrowser/raw/refs/heads/main/downloads/4.1.0/Lantern-4.1.0-universal.dmg) | Open the image, drag Lantern into Applications, then eject the image. |
| Source | [Source archive (.zip)](https://github.com/rudy122116/LanternBrowser/raw/refs/heads/main/downloads/4.1.0/Lantern-4.1.0.zip) | Extract the archive and follow the [build guide](GUIDE.md#building-from-the-archive). |

> **Development builds.** The Windows installer is unsigned. The Mac app is ad hoc signed and has no Apple notarization. Both packages were cross-built on Linux and checked for integrity. Native installation and real provider sign-in still need testing.

## Updating Lantern

Close other profiles and site apps before updating. In 3.9.3 or later, choose **Settings → About Lantern → Update & close** when an update is available. Startup checks are enabled by default for new profiles. Lantern verifies the file, opens Windows Setup or the Mac disk image and then closes. Finish the installation in the system interface. [How updates work](PUBLISHING.md)

**Settings → Security → Disable website JavaScript** reloads open sites and resets their back history. Save your work first.

## New in 4.1.0

- Choose **Settings → Search → Search engine → Lantern Private Web (Alpha)** for online results. DuckDuckGo receives submitted queries and can see the connection’s IP address. Lantern keeps drafts, profile details, cookies and browsing history out of the request.
- **Lantern Local (Alpha)** stays offline. The update preserves your chosen provider.
- [Search privacy, limitations and testing](GUIDE.md#410--private-web-search)

## New in 4.0.0

- A Servo-inspired title strip frames the active page above a wider address field and a compact tab shelf. All 33 theme palettes have been refreshed. Existing themes, toolbar arrangements and settings keep their saved names.
- Choose **Settings → Search → Search engine → Lantern Local (Alpha)** to find open tabs, bookmarks, saved pages, history and a small built-in directory offline. The alpha has no live web index. It skips online suggestions, remote search shortcuts and query history.
- [How to use local search](GUIDE.md#lantern-local-alpha)

![Lantern 4.0.0 Start Page with the Light theme and Lantern Local selected](docs/Lantern-4.0.0.png)

## New in 3.10.0

- **Profiles & Apps** separates sign-ins, bookmarks and settings. Named profiles require Windows or macOS 14 and later.
- **Install site as app** opens an HTTPS page in its own window, sharing the installing profile’s website data.
- **Security → Enhanced fingerprint protection** limits device enumeration and selected graphics and audio APIs.

See [the setup guide](GUIDE.md#3100--profiles-and-site-apps) for limitations. Native OS shortcuts still need real-device checks.

## Everyday browsing

- **Make it yours.** Drag toolbar controls, switch between compact, separate and vertical tabs, and arrange start page widgets. Liquid Glass and reduced motion are optional.
- **Find a page.** Search open tabs and bookmarks from the address bar. In Settings → Search, you can separately enable recent searches and online suggestions. Online suggestions send partial queries to DuckDuckGo.
- **Manage downloads.** Open the floating card with Ctrl+J or ⌘J. Windows also shows transfer speed, progress and remaining time.
- **Control site behavior.** Use the built-in filter lists, edit site exceptions and start a private window with a separate browsing session. Read the [privacy limits](GUIDE.md#privacy-and-platform-limits) before relying on these protections.

## Development

Clone the project and run commands from the directory containing `package.json`. Both operating systems share the same source. See [platform prerequisites and packaging](GUIDE.md#building-from-the-archive).

```sh
git clone https://github.com/rudy122116/LanternBrowser.git
cd LanternBrowser
npm ci
npm start
```

| Directory | Contents |
| --- | --- |
| [src-tauri](src-tauri) | Rust application, native WebViews, filters and storage |
| [ui](ui) and [frontend](frontend) | Browser interface, injected scripts and TypeScript model |
| [Windows](Windows) and [MacOS](MacOS) | Launchers and packaging tools |
| [tests](tests) | Browser fixtures, regression checks and benchmarks |

Run `npm test` for model, installer and Rust tests. Run `npm run test:ui` with Chrome installed or set `CHROME_PATH`. The [performance report](BENCHMARKS.md) covers the 3.9.0 request cache and the 3.6.0 optimization work.

## Reporting problems

[Open an issue](https://github.com/rudy122116/LanternBrowser/issues) with your OS version, Lantern version and the shortest steps that reproduce the problem. Remove passwords, sign-in links, cookies and personal browsing information from screenshots and logs.

## License and credits

Created by **Rudy12**. Lantern is source-available under [custom use and redistribution terms](LICENSE.txt). Read them before publishing a fork. See [third-party notices](Windows/installer/ThirdParty.txt) and [credits](GUIDE.md#references-and-credits).
