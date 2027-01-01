@echo off
setlocal
cd /d "%~dp0.."
set "CARGO_TARGET_DIR=%CD%\src-tauri\target"
if exist "src-tauri\target\release\lantern.exe" goto launch
echo Building Lantern 3.10.0 for the first time. This can take several minutes.
where cargo >nul 2>nul
if errorlevel 1 (
  echo Rust and Cargo are required. Install Rust from https://rustup.rs/ and reopen this file.
  pause
  exit /b 1
)
cargo build --release --locked --manifest-path src-tauri\Cargo.toml
if errorlevel 1 (
  echo Build failed. Please keep this window open to check the error above.
  pause
  exit /b 1
)
:launch
start "" "%CD%\src-tauri\target\release\lantern.exe"
