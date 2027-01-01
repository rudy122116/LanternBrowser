#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
app="$PWD/Lantern.app"
binary="$app/Contents/MacOS/Lantern"
if [[ ! -x "$binary" || "${1:-}" == "--rebuild" || "${1:-}" == "--build-only" ]]; then
    if ! xcode-select -p >/dev/null 2>&1; then
        echo 'Install the Apple developer tools with xcode-select --install and run this again.'
        exit 1
    fi
    if ! command -v cargo >/dev/null; then
        echo 'Install stable Rust from https://rustup.rs/ and run this again.'
        exit 1
    fi
    echo 'Building Lantern 3.10.0. The first build can take several minutes.'
    export CARGO_TARGET_DIR="$PWD/../src-tauri/target"
    cargo build --release --locked --manifest-path ../src-tauri/Cargo.toml
    stage="$(mktemp -d "$PWD/.lantern-install.XXXXXXXX")"
    trap 'rm -rf "$stage"' EXIT
    root="$stage/Lantern.app/Contents"
    mkdir -p "$root/MacOS" "$root/Resources"
    install -m 755 "$CARGO_TARGET_DIR/release/lantern" "$root/MacOS/Lantern"
    cp mac/Info.plist "$root/"
    cp mac/Lantern.icns "$root/Resources/"
    cp ../src-tauri/glass/LICENSE-MIT "$root/Resources/rust-glass-MIT.txt"
    cp ../LICENSE.txt "$root/Resources/Lantern Terms.txt"
    plutil -lint "$root/Info.plist"
    codesign --force --sign - "$stage/Lantern.app"
    codesign --verify --strict "$stage/Lantern.app"
    if [[ -e "$app" ]]; then
        if [[ ! -x "$binary" || -L "$app" || -e "$app.previous" ]]; then
            echo "Move any previous Lantern.app and Lantern.app.previous aside before rebuilding."
            exit 1
        fi
        mv "$app" "$app.previous"
    fi
    mv "$stage/Lantern.app" "$app"
fi
if [[ "${1:-}" != "--build-only" ]]; then
    open "$app"
fi
