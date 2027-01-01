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
!define VERSION "3.10.0"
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
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\LanternSetup_Rudy12") p.r8 ?e'
  Pop $9
  ${If} $9 == 183
    MessageBox MB_ICONSTOP "Another Lantern setup is running. Close it and retry."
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

Var FailedItem
Var WaitCount

; Check for active browsers and transient file locks before touching the install.
; Use OPEN_EXISTING without truncation. No processes are forcibly terminated.
!macro WaitWritable NAME
  StrCpy $FailedItem "${NAME}"
  StrCpy $WaitCount 0
  ${Do}
    ${IfNot} ${FileExists} "$INSTDIR\${NAME}"
      ${ExitDo}
    ${EndIf}
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${NAME}", i 0x40000000, i 0, p 0, i 3, i 0, p 0) p.r9'
    ${If} $9 != -1
      System::Call 'kernel32::CloseHandle(p r9)'
      ${ExitDo}
    ${EndIf}
    IntOp $WaitCount $WaitCount + 1
    ${If} $WaitCount >= 16
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Setup cannot update $INSTDIR\$FailedItem.$\r$\nClose Lantern, including incognito windows. If it is already closed, check write permissions, then click Retry." IDRETRY +2
      Abort
      StrCpy $WaitCount 0
    ${EndIf}
    Sleep 250
  ${Loop}
!macroend

; After an interrupted upgrade, restore a missing original. Otherwise only
; remove the obsolete backup. Never discard the last copy of the browser.
!macro Recover LIVE BACKUP
  StrCpy $FailedItem "${BACKUP}"
  ${If} ${FileExists} "$INSTDIR\${BACKUP}"
    ClearErrors
    ${If} ${FileExists} "$INSTDIR\${LIVE}"
      Delete "$INSTDIR\${BACKUP}"
    ${Else}
      Rename "$INSTDIR\${BACKUP}" "$INSTDIR\${LIVE}"
    ${EndIf}
    IfErrors failed
  ${EndIf}
!macroend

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
  retryInstall:
  StrCpy $FailedItem "installation folder"
  ClearErrors
  SetOutPath "$INSTDIR"
  IfErrors failed
  !insertmacro WaitWritable "Lantern.exe"
  !insertmacro WaitWritable "WebView2Loader.dll"
  !insertmacro WaitWritable "Uninstall.exe"
  !insertmacro Recover "Lantern.exe" "Lantern.old"
  !insertmacro Recover "WebView2Loader.dll" "Loader.old"
  !insertmacro Recover "Uninstall.exe" "Uninstall.old"
  ClearErrors
  SetOverwrite try
  StrCpy $FailedItem "ThirdParty.txt"
  File "ThirdParty.txt"
  IfErrors failed
  StrCpy $FailedItem "LICENSE.txt"
  File "..\..\LICENSE.txt"
  IfErrors failed
  StrCpy $FailedItem "Lantern.new"
  File "/oname=Lantern.new" "${PAYLOAD}\lantern.exe"
  IfErrors failed
  !ifdef DYNAMIC_LOADER
    StrCpy $FailedItem "Loader.new"
    File "/oname=Loader.new" "${PAYLOAD}\WebView2Loader.dll"
    IfErrors failed
  !endif
  SetOverwrite on
  StrCpy $FailedItem "Uninstall.new"
  WriteUninstaller "$INSTDIR\Uninstall.new"
  IfErrors failed
  ${If} ${FileExists} "$INSTDIR\Lantern.exe"
    StrCpy $FailedItem "Lantern.exe"
    Rename "$INSTDIR\Lantern.exe" "$INSTDIR\Lantern.old"
    IfErrors failed
  ${EndIf}
  ${If} ${FileExists} "$INSTDIR\WebView2Loader.dll"
    StrCpy $FailedItem "WebView2Loader.dll"
    Rename "$INSTDIR\WebView2Loader.dll" "$INSTDIR\Loader.old"
    IfErrors restoreApp
  ${EndIf}
  ${If} ${FileExists} "$INSTDIR\Uninstall.exe"
    StrCpy $FailedItem "Uninstall.exe"
    Rename "$INSTDIR\Uninstall.exe" "$INSTDIR\Uninstall.old"
    IfErrors restoreLoader
  ${EndIf}
  !ifdef DYNAMIC_LOADER
    StrCpy $FailedItem "WebView2Loader.dll"
    Rename "$INSTDIR\Loader.new" "$INSTDIR\WebView2Loader.dll"
    IfErrors restoreUninstaller
  !endif
  StrCpy $FailedItem "Lantern.exe"
  Rename "$INSTDIR\Lantern.new" "$INSTDIR\Lantern.exe"
  IfErrors removeNewLoader
  StrCpy $FailedItem "Uninstall.exe"
  Rename "$INSTDIR\Uninstall.new" "$INSTDIR\Uninstall.exe"
  IfErrors revert
  Delete "$INSTDIR\Lantern.old"
  Delete "$INSTDIR\Loader.old"
  Delete "$INSTDIR\Uninstall.old"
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
  removeNewLoader:
    Delete "$INSTDIR\WebView2Loader.dll"
  restoreUninstaller:
    Rename "$INSTDIR\Uninstall.old" "$INSTDIR\Uninstall.exe"
  restoreLoader:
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
    Delete "$INSTDIR\Uninstall.new"
    MessageBox MB_RETRYCANCEL|MB_ICONSTOP "Could not update $FailedItem in $INSTDIR.$\r$\nCheck free space, write access and open Lantern windows. Retry will reuse the extracted setup." IDRETRY retryInstall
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
