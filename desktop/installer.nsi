Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"

!define APP_NAME "我们的故事"
!define APP_VERSION "0.1.0"
!define APP_PUBLISHER "Our Story"
!define APP_EXE "OurStory.exe"
!define APP_KEY "Software\OurStory"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OurStory"
!define WEBVIEW2_KEY "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

Name "${APP_NAME}"
OutFile "release\OurStory-${APP_VERSION}-win64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\OurStory"
InstallDirRegKey HKCU "${APP_KEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64

!define MUI_ABORTWARNING
!define MUI_ICON "app\app.ico"
!define MUI_UNICON "app\app.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "运行 我们的故事"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${WEBVIEW2_KEY}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "${WEBVIEW2_KEY}" "pv"
  ${EndIf}
  ${If} $0 == ""
    IfSilent webview2_done
    MessageBox MB_YESNO|MB_ICONQUESTION "没有检测到 Microsoft Edge WebView2 Runtime。$\r$\n游戏需要它才能运行。$\r$\n$\r$\n是否现在打开下载页面？" IDNO webview2_done
    ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/"
  ${EndIf}
webview2_done:
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "release\OurStory\*.*"

  WriteRegStr HKCU "${APP_KEY}" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateDirectory "$SMPROGRAMS\我们的故事"
  CreateShortCut "$SMPROGRAMS\我们的故事\我们的故事.lnk" "$INSTDIR\${APP_EXE}"
  CreateShortCut "$SMPROGRAMS\我们的故事\卸载.lnk" "$INSTDIR\uninstall.exe"
  CreateShortCut "$DESKTOP\我们的故事.lnk" "$INSTDIR\${APP_EXE}"

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\我们的故事\我们的故事.lnk"
  Delete "$SMPROGRAMS\我们的故事\卸载.lnk"
  RMDir "$SMPROGRAMS\我们的故事"
  Delete "$DESKTOP\我们的故事.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "${APP_KEY}"
SectionEnd

