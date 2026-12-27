; Build with windows/build_installer.py and NSIS 3.13.
Unicode true
RequestExecutionLevel user
SetCompressor zlib
CRCCheck force
ManifestDPIAware true
SetDatablockOptimize on
Name "Codex 星幕"
BrandingText "Starveil  ·  ${SV_VERSION}"
Icon "payload\starveil.ico"
UninstallIcon "payload\starveil.ico"
VIProductVersion "${SV_VERSION}.0"
VIAddVersionKey "FileDescription" "Codex Starveil — Windows x64"
VIAddVersionKey "FileVersion" "${SV_VERSION}"
VIAddVersionKey "ProductName" "Codex Starveil"
VIAddVersionKey "ProductVersion" "${SV_VERSION}"
VIAddVersionKey "LegalCopyright" "© 2026 Waser750"
VIAddVersionKey "CompanyName" "Waser750"
!ifdef STARVEIL_TEST
  OutFile "Starveil-TestOnly.exe"
!else
  OutFile "Codex-Starveil-Setup-x64.exe"
!endif

!include "LogicLib.nsh"
!include "WinVer.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "links.nsh"
!include "MUI2.nsh"
!include "files.nsh"

!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\Waser750.Codex-Starveil"
!define APP "Codex 星幕"
!define OWNER "Waser750.Codex-Starveil.${SV_VERSION}.x64"
!define MUI_ICON "payload\starveil.ico"
!define MUI_UNICON "payload\starveil.ico"
!define MUI_PAGE_HEADER_TEXT "安装 Codex 星幕"
!define MUI_PAGE_HEADER_SUBTEXT "仅为当前用户安装。无需另装 Python 或下载依赖。"
!define MUI_LICENSEPAGE_TEXT_TOP "将创建独立的桌面快捷方式，并保留官方入口。请先阅读使用提示和许可条款。"
!define MUI_LICENSEPAGE_TEXT_BOTTOM "星幕会在启动 Codex 时开放本机调试端口，请仅在可信设备上使用。"
!define MUI_LICENSEPAGE_BUTTON "同意并安装"
!insertmacro MUI_PAGE_LICENSE "payload\Licenses.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_UNCONFIRMPAGE_TEXT_TOP "请先从托盘完全退出通过星幕启动的 Codex。卸载将移除本工具和它创建的快捷方式。聊天、已保存的壁纸设置及官方程序将保留。以后从原来的官方入口启动即可。"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow

Var Base
Var Desk
Var GroupDir
Var Target
!ifdef STARVEIL_TEST
  Var TestBase
!else
  Var RegOwned
!endif
Var BusyGuard
Var InstalledHere

!macro StopWith CODE TEXT
  MessageBox MB_OK|MB_ICONEXCLAMATION "${TEXT}" /SD IDOK
  SetErrorLevel ${CODE}
  Quit
!macroend

!macro RejectLink DIR
  System::Call 'kernel32::GetFileAttributesW(w "${DIR}")i.r7'
  ${If} $7 != -1
    IntOp $7 $7 & 0x400
    ${If} $7 != 0
      !insertmacro StopWith 8 "目录已重定向，操作已停止。请检查 ${DIR}。"
    ${EndIf}
  ${EndIf}
!macroend

!macro InitLocation
  SetShellVarContext current
  SetRegView 64
  !ifdef STARVEIL_TEST
    ; The fixture has no code path to user shell folders or the uninstall registry.
    ReadEnvStr $TestBase "STARVEIL_FIXTURE"
    IfFileExists "$TestBase\fixture.flag" +2
      Quit
    StrCpy $Base "$TestBase\Programs"
    StrCpy $Desk "$TestBase\Desktop"
    StrCpy $GroupDir "$TestBase\Menu\${APP}"
    StrCpy $0 "Local\Starveil.TestMaintenance"
  !else
    StrCpy $Base "$LOCALAPPDATA\Programs"
    StrCpy $Desk "$DESKTOP"
    StrCpy $GroupDir "$SMPROGRAMS\${APP}"
    StrCpy $0 "Local\CodexStarveil.Launch"
  !endif
  StrCpy $Target "$Base\Codex-Starveil"
  System::Call 'kernel32::CreateMutexW(p 0,i 0,w r0)p.r1 ?e'
  Pop $2
  StrCpy $BusyGuard $1
  ${If} $1 P= 0
  ${OrIf} $2 = 183
    !insertmacro StopWith 5 "另一个星幕操作正在进行，请稍后重试。"
  ${EndIf}
  !insertmacro RejectLink "$Base"
  !insertmacro RejectLink "$Target"
  !insertmacro RejectLink "$GroupDir"
!macroend

Function .onInit
  ${IfNot} ${IsNativeAMD64}
    !insertmacro StopWith 6 "请在 x64 版 Windows 上安装。"
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    !insertmacro StopWith 6 "需要 Windows 10 或更高版本。"
  ${EndIf}
  !insertmacro InitLocation
  StrCpy $INSTDIR "$Target"
  StrLen $0 $INSTDIR
  ${If} $0 > 158
    !insertmacro StopWith 6 "当前用户的安装目录路径过长。"
  ${EndIf}
  IfSilent 0 agreeDone
    ${GetParameters} $0
    ClearErrors
    !ifdef STARVEIL_TEST
      ${GetOptions} $0 "/TESTONLY" $1
    !else
      ${GetOptions} $0 "/ACCEPT" $1
    !endif
    IfErrors 0 agreeDone
      SetErrorLevel 7
      Quit
  agreeDone:
  ReadINIStr $0 "$INSTDIR\Starveil.ini" "Install" "Owner"
  ${If} $0 == "${OWNER}"
  ${AndIf} ${FileExists} "$INSTDIR\Uninstall.exe"
    MessageBox MB_OK|MB_ICONINFORMATION "星幕已安装。需要重新安装时，请先在开始菜单卸载星幕。" /SD IDOK
    SetErrorLevel 0
    Quit
  ${EndIf}
  IfFileExists "$INSTDIR\*.*" conflict
  IfFileExists "$Desk\${APP}.lnk" conflict
  IfFileExists "$GroupDir\${APP}.lnk" conflict
  IfFileExists "$GroupDir\卸载星幕，恢复原版.lnk" conflict
  !ifndef STARVEIL_TEST
    ClearErrors
    EnumRegValue $0 HKCU "${ARP}" 0
    IfErrors +2
      Goto conflict
  !endif
  ClearErrors
  Return
  conflict:
    !insertmacro StopWith 3 "发现已有的星幕目录、同名快捷方式或安装记录。为保护现有内容，尚未安装。请先卸载旧版或另存同名入口。"
FunctionEnd

!macro CleanOwned
  SetOutPath "$TEMP"
  !insertmacro RemoveOwnedLinkWithArgs "$Desk\${APP}.lnk" "$INSTDIR\runtime\pythonw.exe" '-I -B -X utf8 "$INSTDIR\launch.pyw"'
  !insertmacro RemoveOwnedLinkWithArgs "$GroupDir\${APP}.lnk" "$INSTDIR\runtime\pythonw.exe" '-I -B -X utf8 "$INSTDIR\launch.pyw"'
  !insertmacro RemoveOwnedLink "$GroupDir\卸载星幕，恢复原版.lnk" "$INSTDIR\Uninstall.exe"
  RMDir "$GroupDir"
  !ifndef STARVEIL_TEST
    ReadRegStr $0 HKCU "${ARP}" "UninstallString"
    ${If} $0 == '"$INSTDIR\Uninstall.exe"'
    ${OrIf} $RegOwned == 1
      DeleteRegKey HKCU "${ARP}"
    ${EndIf}
  !endif
  !insertmacro RemovePayload
  Delete "$INSTDIR\Starveil.ini"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
!macroend

Section "星幕"
  ; Claim a new directory, never merge into a pre-existing installation.
  CreateDirectory "$Base"
  System::Call 'kernel32::CreateDirectoryW(w "$INSTDIR",p 0)i.r0'
  ${If} $0 == 0
    !insertmacro StopWith 3 "无法创建独立安装目录，未覆盖已有文件。"
  ${EndIf}
  StrCpy $InstalledHere 1
  ClearErrors
  SetOverwrite try
  !insertmacro ExtractPayload
  SetOutPath "$INSTDIR"
  ClearErrors
  ExecWait '"$INSTDIR\runtime\pythonw.exe" -I -B -X utf8 "$INSTDIR\launch.pyw" --self-test' $0
  IfErrors failed
  StrCmp $0 0 0 failed
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors failed
  CreateDirectory "$GroupDir"
  IfErrors failed
  CreateDirectory "$Desk"
  IfErrors failed
  IfFileExists "$Desk\${APP}.lnk" failed
  IfFileExists "$GroupDir\${APP}.lnk" failed
  IfFileExists "$GroupDir\卸载星幕，恢复原版.lnk" failed
  ClearErrors
  CreateShortcut "$Desk\${APP}.lnk" "$INSTDIR\runtime\pythonw.exe" '-I -B -X utf8 "$INSTDIR\launch.pyw"' "$INSTDIR\starveil.ico" 0 SW_SHOWNORMAL "" "用星幕打开 Codex"
  IfErrors failed
  CreateShortcut "$GroupDir\${APP}.lnk" "$INSTDIR\runtime\pythonw.exe" '-I -B -X utf8 "$INSTDIR\launch.pyw"' "$INSTDIR\starveil.ico" 0 SW_SHOWNORMAL "" "用星幕打开 Codex"
  IfErrors failed
  CreateShortcut "$GroupDir\卸载星幕，恢复原版.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0 SW_SHOWNORMAL "" "卸载星幕，保留 Codex 与聊天"
  IfErrors failed
  !ifndef STARVEIL_TEST
    StrCpy $RegOwned 1
    WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegStr HKCU "${ARP}" "DisplayName" "Codex 星幕"
    WriteRegStr HKCU "${ARP}" "Publisher" "Waser750"
    WriteRegStr HKCU "${ARP}" "DisplayVersion" "${SV_VERSION}"
    WriteRegStr HKCU "${ARP}" "DisplayIcon" "$INSTDIR\starveil.ico"
    WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${ARP}" "URLInfoAbout" "https://github.com/Waser750/Codex-Starveil"
    WriteRegDWORD HKCU "${ARP}" "EstimatedSize" ${SV_SIZE}
    WriteRegDWORD HKCU "${ARP}" "NoModify" 1
    WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
    IfErrors failed
  !endif
  WriteINIStr "$INSTDIR\Starveil.ini" "Install" "Owner" "${OWNER}"
  IfErrors failed
  StrCpy $InstalledHere 0
  MessageBox MB_OK|MB_ICONINFORMATION "已创建桌面快捷方式「Codex 星幕」。首次使用前，请先从托盘完全退出 Codex。以后双击新图标启动，按 Ctrl + Alt + B 设置外观。" /SD IDOK
  SetErrorLevel 0
  Goto done
  failed:
    ${If} $InstalledHere == 1
      !insertmacro CleanOwned
    ${EndIf}
    !insertmacro StopWith 2 "安装失败，已尝试撤销本次写入。请检查可用空间、文件权限及安装包完整性。"
  done:
SectionEnd

Function un.onInit
  !insertmacro InitLocation
  ${If} $INSTDIR != $Target
    !insertmacro StopWith 8 "卸载程序不在原安装位置，已停止。"
  ${EndIf}
  !insertmacro CheckPaths
  ReadINIStr $0 "$INSTDIR\Starveil.ini" "Install" "Owner"
  ${If} $0 != "${OWNER}"
    !insertmacro StopWith 8 "无法确认星幕安装记录，已保留现有文件。"
  ${EndIf}
FunctionEnd

Section "Uninstall"
  ; Do not interrupt active sessions or leave a partially removed interpreter.
  IfFileExists "$INSTDIR\runtime\python314.dll" 0 ready
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\runtime\python314.dll",i 0x40000000,i 0,p 0,i 3,i 0,p 0)p.r1'
    ${If} $1 P= -1
      !insertmacro StopWith 4 "星幕仍在运行或文件被占用。请先从系统托盘完全退出 Codex，再卸载。"
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r1)'
  ready:
  !insertmacro CleanOwned
  MessageBox MB_OK|MB_ICONINFORMATION "星幕已卸载。下次请从官方 Codex 入口启动。聊天和保存的外观设置已保留。" /SD IDOK
  SetErrorLevel 0
SectionEnd
