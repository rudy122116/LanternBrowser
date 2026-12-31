Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!include "WordFunc.nsh"
!define WEBVIEW_KEY "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define WEBVIEW_URL "https://developer.microsoft.com/microsoft-edge/webview2/"
Var RuntimeVersion
!ifndef VERSION
!define VERSION "3.9.0"
!endif
!ifndef PAYLOAD
!define PAYLOAD "..\..\src-tauri\target\x86_64-pc-windows-msvc\release"
!endif
!ifndef OUTPUT
!define OUTPUT "..\..\dist\Lantern-Setup-${VERSION}-x64.exe"
!endif
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lantern"
Name "Lantern"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Lantern"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Lantern"
VIAddVersionKey "FileDescription" "Lantern browser installer"
VIAddVersionKey "CompanyName" "Rudy12"
VIAddVersionKey "LegalCopyright" "Rudy12"
VIAddVersionKey "FileVersion" "${VERSION}"
!define MUI_ICON "..\..\src-tauri\icons\lantern.ico"
!define MUI_UNICON "..\..\src-tauri\icons\lantern.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "Install Lantern ${VERSION} for your Windows account.$\r$\n$\r$\nClose all Lantern windows before updating. Your profile and default browser choice stay unchanged."
!insertmacro MUI_PAGE_WELCOME
Page custom TermsShow TermsLeave
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Lantern.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!include "Terms.nsh"

Function .onInit
  ; A silent installation cannot display or collect agreement.
  ${If} ${Silent}
    SetErrorLevel 2
    Quit
  ${EndIf}
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Lantern requires 64-bit Windows."
    Abort
  ${EndIf}
  SetShellVarContext current
  SetRegView 64
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Lantern"
FunctionEnd

; Microsoft documents the machine record in the 32-bit registry view
; on x64 Windows. Read the user record separately and restore our 64-bit
; uninstall view before returning. Never run Lantern out of the temp folder.
Function DetectWebView
  StrCpy $RuntimeVersion ""
  SetRegView 32
  ReadRegStr $0 HKLM "${WEBVIEW_KEY}" "pv"
  SetRegView 64
  ${VersionCompare} "$0" "0.0.0.0" $1
  ${If} $1 == 1
    StrCpy $RuntimeVersion $0
  ${Else}
    ReadRegStr $0 HKCU "${WEBVIEW_KEY}" "pv"
    ${VersionCompare} "$0" "0.0.0.0" $1
    ${If} $1 == 1
      StrCpy $RuntimeVersion $0
    ${EndIf}
  ${EndIf}
  ClearErrors
FunctionEnd

Function CheckWebView
  check:
  Call DetectWebView
  ${If} $RuntimeVersion == ""
    MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "Setup could not verify the WebView2 Runtime. Lantern needs it to display pages.$\r$\n$\r$\nYes opens Microsoft's download page. Install the Evergreen Runtime, then retry.$\r$\nNo installs Lantern anyway if your runtime is already available.$\r$\nCancel stops setup." /SD IDNO IDYES download IDNO proceed
    Abort
    download:
      ExecShell "open" "${WEBVIEW_URL}"
      MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "After installing the Microsoft Edge WebView2 Evergreen Runtime, click Retry.$\r$\n$\r$\n${WEBVIEW_URL}" /SD IDCANCEL IDRETRY check
      Abort
    proceed:
      DetailPrint "WebView2 was not detected in the registry. Continuing installation."
  ${Else}
    DetailPrint "Found Microsoft Edge WebView2 $RuntimeVersion"
  ${EndIf}
  ClearErrors
FunctionEnd

Section "Lantern and Start menu shortcuts" Browser
  SectionIn RO
  ${If} $TermsRead != 1
  ${OrIf} $TermsAccepted != 1
    SetErrorLevel 2
    Abort
  ${EndIf}
  Call CheckWebView
  ReadRegStr $1 HKCU "${UNKEY}" "InstallLocation"
  ${If} $1 != "$INSTDIR"
  ${AndIf} ${FileExists} "$INSTDIR\*.*"
    MessageBox MB_OK|MB_ICONSTOP "The Lantern folder is already in use. Move it before installing."
    Abort
  ${EndIf}
  ; Preserve any existing install until extraction finishes. If an initial
  ; install fails, remove its staged notices so a retry is not blocked.
  StrCpy $2 $1
  ClearErrors
  SetOutPath "$INSTDIR"
  IfErrors failed
  SetOverwrite try
  File "ThirdParty.txt"
  File "..\..\LICENSE.txt"
  File "/oname=Lantern.new" "${PAYLOAD}\lantern.exe"
  !ifdef DYNAMIC_LOADER
    File "/oname=Loader.new" "${PAYLOAD}\WebView2Loader.dll"
  !endif
  SetOverwrite on
  IfErrors failed
  ${If} ${FileExists} "$INSTDIR\Lantern.exe"
    Rename "$INSTDIR\Lantern.exe" "$INSTDIR\Lantern.old"
    IfErrors failed
  ${EndIf}
  ${If} ${FileExists} "$INSTDIR\WebView2Loader.dll"
    Rename "$INSTDIR\WebView2Loader.dll" "$INSTDIR\Loader.old"
    IfErrors restoreApp
  ${EndIf}
  !ifdef DYNAMIC_LOADER
    Rename "$INSTDIR\Loader.new" "$INSTDIR\WebView2Loader.dll"
    IfErrors restoreLoader
  !endif
  Rename "$INSTDIR\Lantern.new" "$INSTDIR\Lantern.exe"
  IfErrors restoreLoader
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors revert
  Delete "$INSTDIR\Lantern.old"
  Delete "$INSTDIR\Loader.old"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Lantern"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Rudy12"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\Lantern.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  CreateDirectory "$SMPROGRAMS\Lantern"
  CreateShortcut "$SMPROGRAMS\Lantern\Lantern.lnk" "$INSTDIR\Lantern.exe"
  CreateShortcut "$SMPROGRAMS\Lantern\Lantern Incognito.lnk" "$INSTDIR\Lantern.exe" "--private"
  Goto done
  revert:
    Delete "$INSTDIR\Lantern.exe"
  restoreLoader:
    Delete "$INSTDIR\WebView2Loader.dll"
    Rename "$INSTDIR\Loader.old" "$INSTDIR\WebView2Loader.dll"
  restoreApp:
    Rename "$INSTDIR\Lantern.old" "$INSTDIR\Lantern.exe"
  failed:
    ${If} $2 != "$INSTDIR"
      Delete "$INSTDIR\ThirdParty.txt"
      Delete "$INSTDIR\LICENSE.txt"
    ${EndIf}
    Delete "$INSTDIR\Lantern.new"
    Delete "$INSTDIR\Loader.new"
    MessageBox MB_ICONSTOP "Close all Lantern windows and check disk space, then try again."
    Abort
  done:
SectionEnd

Section /o "Desktop shortcut" Desktop
  ClearErrors
  CreateShortcut "$DESKTOP\Lantern.lnk" "$INSTDIR\Lantern.exe"
  IfErrors +2
  WriteRegDWORD HKCU "${UNKEY}" "DesktopShortcut" 1
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
!insertmacro MUI_DESCRIPTION_TEXT ${Browser} "Includes regular and incognito Start menu entries."
!insertmacro MUI_DESCRIPTION_TEXT ${Desktop} "Also put Lantern on your desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ClearErrors
  Delete "$INSTDIR\Lantern.exe"
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "Close Lantern before uninstalling."
    Abort
  ${EndIf}
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$SMPROGRAMS\Lantern\Lantern.lnk"
  Delete "$SMPROGRAMS\Lantern\Lantern Incognito.lnk"
  RMDir "$SMPROGRAMS\Lantern"
  ReadRegDWORD $1 HKCU "${UNKEY}" "DesktopShortcut"
  ${If} $1 == 1
    Delete "$DESKTOP\Lantern.lnk"
  ${EndIf}
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$INSTDIR\ThirdParty.txt"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
