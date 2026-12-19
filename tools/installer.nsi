; Down, Down, Down - Windows installer (NSIS 3).
; Build it with: npm run desktop   (see tools/build-desktop.mjs)
; Installs per user, so Windows does not ask for an administrator password.
; The flow is short on purpose: choose the folder, click Install, click Finish
; (with "Play" ticked) and the game opens in its own Chrome or Edge window.

Unicode true
SetCompressor /SOLID lzma

!define APPNAME "Down, Down, Down"
!define VERSION "2.0.0"
!define LAUNCHER "Play Down Down Down.cmd"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DownDownDown"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "StrFunc.nsh"
${StrRep}

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\DownDownDown"
InstallDirRegKey HKCU "Software\DownDownDown" "InstallDir"
RequestExecutionLevel user
BrandingText "${APPNAME} ${VERSION}"
ShowInstDetails nevershow

!define MUI_ICON "DownDownDown.ico"
!define MUI_UNICON "DownDownDown.ico"
!define MUI_ABORTWARNING
!define MUI_DIRECTORYPAGE_TEXT_TOP "Choose where the game goes. Click Install to copy it there."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchGame
!define MUI_FINISHPAGE_RUN_TEXT "Play ${APPNAME} now"

!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

VIProductVersion "2.0.0.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Hudmebac"

Var Browser
Var GameUrl

; The game opens in its own window (no tabs, no address bar, no console flash)
; when Chrome or Edge is installed. Otherwise the default browser opens it.
Function FindBrowser
  StrCpy $Browser ""
  ${If} ${FileExists} "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
    StrCpy $Browser "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES\Google\Chrome\Application\chrome.exe"
    StrCpy $Browser "$PROGRAMFILES\Google\Chrome\Application\chrome.exe"
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    StrCpy $Browser "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
    StrCpy $Browser "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe"
    StrCpy $Browser "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe"
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
    StrCpy $Browser "$LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
  ${EndIf}
FunctionEnd

Function LaunchGame
  ${If} $Browser != ""
    StrCpy $GameUrl "$INSTDIR"
    ${StrRep} $GameUrl "$GameUrl" "\" "/"
    Exec '"$Browser" --app="file:///$GameUrl/DownDownDown.html" --window-size=1024,660'
  ${Else}
    ExecShell "open" "$INSTDIR\DownDownDown.html"
  ${EndIf}
FunctionEnd

Section "Install"
  SetShellVarContext current

  SetOutPath "$INSTDIR"
  File "DownDownDown.html"
  File "${LAUNCHER}"
  File "DownDownDown.ico"
  File "README.txt"

  SetOutPath "$INSTDIR\public\sound"
  File "public/sound/down.mp3"
  File "public/sound/downinst.mp3"
  File "public/sound/downbeetinst.mp3"
  File "public/sound/downstars.mp3"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\DownDownDown" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "Hudmebac"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\DownDownDown.ico"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1

  Call FindBrowser
  StrCpy $GameUrl "$INSTDIR"
  ${StrRep} $GameUrl "$GameUrl" "\" "/"
  StrCpy $R1 "--app=file:///$GameUrl/DownDownDown.html --window-size=1024,660"

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  ${If} $Browser != ""
    CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$Browser" "$R1" "$INSTDIR\DownDownDown.ico" 0
    CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$Browser" "$R1" "$INSTDIR\DownDownDown.ico" 0
  ${Else}
    CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\DownDownDown.html" "" "$INSTDIR\DownDownDown.ico" 0
    CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\DownDownDown.html" "" "$INSTDIR\DownDownDown.ico" 0
  ${EndIf}
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Uninstall ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  SetShellVarContext current

  Delete "$INSTDIR\DownDownDown.html"
  Delete "$INSTDIR\${LAUNCHER}"
  Delete "$INSTDIR\DownDownDown.ico"
  Delete "$INSTDIR\README.txt"
  Delete "$INSTDIR\public\sound\down.mp3"
  Delete "$INSTDIR\public\sound\downinst.mp3"
  Delete "$INSTDIR\public\sound\downbeetinst.mp3"
  Delete "$INSTDIR\public\sound\downstars.mp3"
  RMDir "$INSTDIR\public\sound"
  RMDir "$INSTDIR\public"

  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"

  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\DownDownDown"

  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
