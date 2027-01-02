# Lantern release notes

## 4.3.0 · Start Page editor and broader search

- Retire the six preset home designs. Arrange and toggle individual sections, size the heading, clock and search field, and set page spacing and widget columns.
- Simplify all browser sliders and commit the value even when an input preview ran in the previous frame.
- Add Shopping, Photos, Videos, News, Books and Maps filters. Expand publisher feeds, load photo previews on demand and improve prefix and typo matching.
- Add session-only index imports and an optional public site index builder. Coverage is limited and feed availability can vary.
- [Downloads and checksums](downloads/4.3.0)

## 4.2.0 · Independent Private Web and simpler themes

- Replace the Private Web provider with a Lantern-built index. Keep queries on the device and update entries from a limited set of publisher feeds. Migrate Local to Private Web with automatic refresh off.
- Use the whole tab for results, category filters, quoted phrases, exclusions, typo matching and site filters.
- Refresh the 32 remaining themes and simplify the toolbar, panels, widgets and settings. Retire Safari and Liquid Glass.
- [Downloads and checksums](downloads/4.2.0)

## 4.1.0 · Private Web search

- Add opt-in web results through a dedicated cookie-free Rust client. Search only on submission and display text results inside Lantern.
- Preserve offline Local and both Lantern privacy choices in incognito. Never silently retry with another provider.
- Test request headers and form data on loopback, parser limits, invalid links, stale replies and engine switching. The public provider could not be contacted from the build environment.
- [Downloads and checksums](downloads/4.1.0)

## 4.0.0 · New browser design and Lantern Local

- Introduce a centered page title, separate window controls, an expanded address field, compact tab accents and refreshed Settings, menus and Start Page.
- Keep the existing 22 settings categories, 214 rows, theme names, browsing engines and custom layouts. Mist now has a layered landscape on the Lantern layout with the Halo finish.
- Add an optional local search engine with source filters, accent-insensitive matching and offline results. Private windows search only private tabs and the built-in directory.
- [Downloads and checksums](downloads/4.0.0)

## 3.10.0 · Profiles, site apps and device privacy

- Create, rename and open separate local browser profiles and preserve the original Default profile.
- Install HTTPS sites as compact windows with Windows Start menu shortcuts or Mac application launchers. Remove launchers without deleting cookies.
- Restrict access to device information under Security. Test coverage includes profile isolation, launcher URL validation, private windows and protected frames.
- [Downloads and checksums](downloads/3.10.0)

## 3.9.3 · Setup recovery and in-app updates

- Wait for locked Windows installation files, restore missing originals from backups and show a file-specific Retry prompt.
- Check GitHub at startup by default for new profiles. Preserve existing settings and skip private windows.
- Choose Update & close to verify and open the package without visiting Downloads. The installer remains interactive.
- [Downloads and checksums](downloads/3.9.3)

## 3.9.2 · Tab search and video playback

- Keep the page visible in Search Tabs. Filter in place and use arrow keys and Enter to select a result.
- Reduce duplicate work for YouTube player data and skip unrelated progress-bar changes. Extend embedded-player and mobile ad filtering.
- Reuse exact host and path decisions in a bounded in-memory cache. [Performance tests](BENCHMARKS.md)
- [Downloads and checksums](downloads/3.9.2)

## 3.9.1 · Toolbar panels and download progress

- Keep the website visible behind toolbar menus, privacy controls and downloads.
- Use the existing Windows toolbar for popup interaction. Show combined progress below the download icon and an activity indicator for unknown totals.
- Reduce [popup message traffic](BENCHMARKS.md) and add regression coverage for panel visibility, dismissal and bookmarks.
- [Downloads and checksums](downloads/3.9.1)

## 3.9.0 · GitHub updates and website security

- Check GitHub manually or at startup, then download an installer with size and SHA-256 verification. Updating requires approval and manual installation.
- Disable website JavaScript through native WebView settings. Website tabs reload when you switch the setting.
- Cache repeated host matches, skip unnecessary click messages and batch dark-mode changes during rapid page edits. [Performance results](BENCHMARKS.md)
- [Downloads and checksums](downloads/3.9.0) · [Stable update manifest](updates/stable.json)

## 3.8.2 · Sign-in windows

- Let a website handle a login click before routing ordinary new-tab links.
- Support user-initiated native popup windows, including windows opened blank and navigated later. Preserve the connection to the original page.
- Add [local sign-in checks](tests/popup-local.cjs) with no accounts or credentials. Identity providers can still reject embedded browsers.

## 3.8.1 · Popup placement

- Anchor Downloads to the movable toolbar button and align suggestions with the search field, including when a separate tab strip is visible.

## 3.8.0 · Search and downloads

- Add local suggestions, optional online autocomplete, keyboard selection and up to 20 optional recent searches. Private windows disable online suggestions and recent searches.
- Replace the full-height downloads sidebar with a floating card and add reduced-motion-aware transitions for Downloads and Bookmarks.

## 3.7.0 · Toolbar and glass

- Add drag and keyboard toolbar customization, Liquid Glass controls and universal macOS disk image packaging.

## 3.6.1 · Windows startup

- Repair the Windows executable import table and add installer checks for unreachable imports.

## 3.6.0 · Performance

- Share the Rust and interface code across platforms, cache compiled filters, load noncritical UI modules on demand and reduce profile updates. See the [benchmark results](BENCHMARKS.md).
