#!/bin/bash
# Build the universal drag-to-Applications image from a clean source checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export MACOSX_DEPLOYMENT_TARGET=12.0
export CARGO_TARGET_DIR="$PWD/src-tauri/target"
if [[ ! -x node_modules/.bin/tsc ]]; then npm ci; fi
npm run assets
rustup target add aarch64-apple-darwin x86_64-apple-darwin
for arch in aarch64 x86_64; do
  cargo build --release --locked --target "$arch-apple-darwin" --manifest-path src-tauri/Cargo.toml
done
mkdir -p dist
stage="$(mktemp -d "$PWD/dist/.dmg.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
app="$stage/Lantern.app"
mkdir -p "$app/Contents/"{MacOS,Resources}
cp MacOS/mac/Info.plist "$app/Contents/"
cp MacOS/mac/Lantern.icns "$app/Contents/Resources/"
cp src-tauri/glass/LICENSE-MIT "$app/Contents/Resources/rust-glass-MIT.txt"
cp LICENSE.txt "$app/Contents/Resources/Lantern Terms.txt"
exe="$app/Contents/MacOS/Lantern"
lipo -create "$CARGO_TARGET_DIR"/{aarch64,x86_64}-apple-darwin/release/lantern -output "$exe"
chmod 755 "$exe"
lipo -verify_arch x86_64 arm64 "$exe"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict --verbose "$app"
ln -s /Applications "$stage/Applications"
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
output="$PWD/dist/Lantern-$version-universal.dmg"
hdiutil create -ov -format UDZO -fs HFS+ -volname Lantern -srcfolder "$stage" "$output"
hdiutil verify "$output"
echo "Created $output"
