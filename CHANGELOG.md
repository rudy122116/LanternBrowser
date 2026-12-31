# Lantern release notes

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
