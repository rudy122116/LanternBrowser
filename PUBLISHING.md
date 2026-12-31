# Publishing Lantern updates

For each requested Lantern update, publish the tested source and packages to [rudy122116/LanternBrowser](https://github.com/rudy122116/LanternBrowser) on the main branch. Preserve old version directories. A release must have a new numeric major.minor.patch version.

1. Update package.json, package-lock.json, Cargo.toml, Cargo.lock, the browser UI, launcher scripts, installer metadata, Info.plist and documentation. Run the tests and platform builds described in the guide. Test installation and sign-in on both platforms when available and record outstanding checks.
2. Place the final Windows x64 installer, universal macOS disk image and clean source ZIP in dist. Use the filenames in tools/release.cjs. Exclude credentials, Git metadata, build folders, previously published downloads and other local files from the ZIP.
3. Run `node tools/release.cjs dist` from the repository root. This stages packages and SHA-256 checksums in downloads under the package version and updates updates/stable.json. The script does not publish to GitHub.
4. Update README.md, GUIDE.md and CHANGELOG.md. Commit the source, complete version directory and stable manifest together. Push without force after checking for upstream changes. Verify the files and hashes on main and confirm that the previous version can detect the newer version. Never overwrite the bytes for an existing version.
5. The client checks only the fixed GitHub raw URL for this repository. A manifest contains a version, sizes in bytes and SHA-256 checksums. The client derives filenames locally and ignores older or equal versions. Allow time for GitHub caches to refresh.

## Trust model

The manifest and files share a repository. A matching checksum detects corruption, but cannot protect against someone who controls the repository. Protect publishing access. Never put signing keys in this repository. Do not silently run downloads or disable operating system protection.
