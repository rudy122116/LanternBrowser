; Native, keyboard-accessible, word-wrapped terms. Controls start disabled
; every time the page is opened, including after navigating Back.
!include "nsDialogs.nsh"
!include "WinMessages.nsh"

Var TermsBody
Var TermsBox
Var TermsStatus
Var TermsNext
Var TermsLastChar
Var TermsBottom
Var TermsRead
Var TermsAccepted

Function TermsTick
  ; Use the position of the final character in the formatted text area.
  ; This accounts for wrapping, DPI, fonts and keyboard/scrollbar navigation.
  SendMessage $TermsBody ${EM_GETFIRSTVISIBLELINE} 0 0 $0
  ${If} $0 <= 0
    Return
  ${EndIf}
  SendMessage $TermsBody ${EM_POSFROMCHAR} $TermsLastChar 0 $1
  ${If} $1 == -1
    Return
  ${EndIf}
  IntOp $1 $1 >> 16
  ${If} $1 >= 0
  ${AndIf} $1 < $TermsBottom
    ${NSD_KillTimer} TermsTick
    StrCpy $TermsRead 1
    EnableWindow $TermsBox 1
    ${NSD_SetText} $TermsStatus "Check the box to continue, or choose Cancel to exit."
  ${EndIf}
FunctionEnd

Function TermsToggle
  Pop $0 ; handle supplied by nsDialogs
  ${NSD_GetState} $TermsBox $1
  StrCpy $TermsAccepted 0
  ${If} $TermsRead == 1
  ${AndIf} $1 == ${BST_CHECKED}
    StrCpy $TermsAccepted 1
  ${EndIf}
  EnableWindow $TermsNext $TermsAccepted
FunctionEnd

Function TermsShow
  StrCpy $TermsAccepted 0
  StrCpy $TermsRead 0
  !insertmacro MUI_HEADER_TEXT "Readme and use terms" "Lantern ${VERSION}   |   Created by Rudy12"
  nsDialogs::Create 1018
  Pop $0
  StrCmp $0 error termsError
  GetDlgItem $TermsNext $HWNDPARENT 1
  EnableWindow $TermsNext 0

  ${NSD_CreateLabel} 0 0 100% 12u "Scroll to the end to unlock the agreement. You can also use Page Down."
  Pop $TermsStatus
  nsDialogs::CreateControl EDIT "${DEFAULT_STYLES}|${WS_TABSTOP}|${ES_MULTILINE}|${ES_AUTOVSCROLL}|${WS_VSCROLL}" "${WS_EX_CLIENTEDGE}" 0 14u 100% 103u ""
  Pop $TermsBody
  StrCmp $TermsBody error termsError
  ${NSD_CreateCheckBox} 0 121u 100% 16u "I agree to the Lantern use and redistribution terms."
  Pop $TermsBox
  StrCmp $TermsBox error termsError
  EnableWindow $TermsBox 0
  ${NSD_OnClick} $TermsBox TermsToggle

  ; Stream the same ASCII/CRLF file we distribute. Validate length to prevent
  ; accepting a truncated document. Only text is extracted before consent.
  InitPluginsDir
  ClearErrors
  File "/oname=$PLUGINSDIR\LanternTerms.txt" "..\..\LICENSE.txt"
  IfErrors termsError
  FileOpen $0 "$PLUGINSDIR\LanternTerms.txt" r
  IfErrors termsError
  FileSeek $0 0 END $2
  FileSeek $0 0 SET
  readLine:
    ClearErrors
    FileRead $0 $1
    IfErrors loaded
    SendMessage $TermsBody ${EM_REPLACESEL} 0 "STR:$1"
    Goto readLine
  loaded:
  FileClose $0
  ClearErrors
  SendMessage $TermsBody ${WM_GETTEXTLENGTH} 0 0 $1
  IntCmp $1 $2 0 termsError termsError
  IntOp $TermsLastChar $1 - 1
  SendMessage $TermsBody ${EM_SETREADONLY} 1 0
  SendMessage $TermsBody ${EM_SETSEL} 0 0
  SendMessage $TermsBody ${EM_SCROLLCARET} 0 0
  SendMessage $TermsBody ${WM_VSCROLL} 6 0 ; SB_TOP
  System::Alloc 16
  Pop $2
  StrCmp $2 0 termsError
  SendMessage $TermsBody ${EM_GETRECT} 0 $2
  System::Call '*$2(i,i,i,i .r3)'
  System::Free $2
  StrCpy $TermsBottom $3
  IntCmp $TermsBottom 0 termsError termsError 0
  ${NSD_SetFocus} $TermsBody
  ${NSD_CreateTimer} TermsTick 125
  nsDialogs::Show
  ${NSD_KillTimer} TermsTick
  EnableWindow $TermsNext 1
  Return
  termsError:
    MessageBox MB_OK|MB_ICONSTOP "Setup could not display the full Lantern terms. Please get a fresh installer."
    SetErrorLevel 1
    Quit
FunctionEnd

Function TermsLeave
  ${If} $TermsRead != 1
  ${OrIf} $TermsAccepted != 1
    Abort
  ${EndIf}
FunctionEnd
