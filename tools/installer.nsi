; Down, Down, Down - Windows installer (NSIS 3).
; Build it with: npm run desktop   (see tools/build-desktop.mjs)
; Installs per user, so Windows does not ask for an administrator password.

Unicode true
SetCompressor /SOLID lzma

!define APPNAME "Down, Down, Down"
!define VERSION "2.0.0"
!define LAUNCHER "Play Down Down Down.cmd"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DownDownDown"

!include "MUI2.nsh"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\DownDownDown"
InstallDirRegKey HKCU "Software\DownDownDown" "InstallDir"
RequestExecutionLevel user

!define MUI_ICON "DownDownDown.ico"
!define MUI_UNICON "DownDownDown.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${LAUNCHER}"
!define MUI_FINISHPAGE_RUN_TEXT "Play ${APPNAME} now"

!insertmacro MUI_PAGE_WELCOME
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

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${LAUNCHER}" "" "$INSTDIR\DownDownDown.ico" 0
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Uninstall ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${LAUNCHER}" "" "$INSTDIR\DownDownDown.ico" 0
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
