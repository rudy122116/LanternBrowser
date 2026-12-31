@echo off
setlocal
cd /d "%~dp0.."
set "NSIS=%ProgramFiles(x86)%\NSIS\makensis.exe"
if not exist "%NSIS%" set "NSIS=%ProgramFiles%\NSIS\makensis.exe"
if not exist "%NSIS%" for %%F in (makensis.exe) do set "NSIS=%%~$PATH:F"
if not exist "%NSIS%" (
  echo Install NSIS 3 first from https://nsis.sourceforge.io/Download
  exit /b 1
)
if not exist node_modules\.bin\tsc.cmd (
  call npm.cmd ci || exit /b 1
)
call npm.cmd run assets || exit /b 1
set "CARGO_TARGET_DIR=%CD%\src-tauri\target"
cargo build --target x86_64-pc-windows-msvc --release --locked --manifest-path src-tauri\Cargo.toml || exit /b 1
node tools\check-windows.cjs "%CARGO_TARGET_DIR%\x86_64-pc-windows-msvc\release\lantern.exe" static || exit /b 1
if not exist dist mkdir dist
"%NSIS%" /V3 Windows\installer\Lantern.nsi || exit /b 1
echo Installer ready in "%CD%\dist"
