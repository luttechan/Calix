; Tauri 2.12.4 template, modified for publisher-independent install paths.
; Upstream SHA256: d00089d3b1a2c4a30d7b6e098079100cb8f25e980f84d4515aca4597b95e967d
; License: LICENSE-MIT.txt
Unicode true
ManifestDPIAware true
; Add in `dpiAwareness` `PerMonitorV2` to manifest for Windows 10 1607+ (note this should not affect lower versions since they should be able to ignore this and pick up `dpiAware` `true` set by `ManifestDPIAware true`)
; Currently undocumented on NSIS's website but is in the Docs folder of source tree, see
; https://github.com/kichik/nsis/blob/5fc0b87b819a9eec006df4967d08e522ddd651c9/Docs/src/attributes.but#L286-L300
; https://github.com/tauri-apps/tauri/pull/10106
ManifestDPIAwareness PerMonitorV2

!if "{{compression}}" == "none"
  SetCompress off
!else
  ; Set the compression algorithm. We default to LZMA.
  SetCompressor /SOLID "{{compression}}"
!endif

; Keep above !include to stay ahead of any plugin command
; see https://github.com/tauri-apps/tauri/pull/15422#discussion_r3289239624
{{#if signed_plugins_path}}
!addplugindir "{{signed_plugins_path}}"
{{/if}}

!define MUI_CUSTOMFUNCTION_GUIINIT CalixSetupGuiInit
!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "utils.nsh"
!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "Win\RestartManager.nsh"
!include "StrFunc.nsh"
${StrCase}
${StrLoc}

{{#if installer_hooks}}
!include "{{installer_hooks}}"
{{/if}}

SetFont "${CALIX_SETUP_FONT_FACE}" 9

!define WEBVIEW2APPGUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

!define MANUFACTURER "{{manufacturer}}"
!define PRODUCTNAME "Calix"
!define CALIXDISPLAYNAME "{{product_name}}"
!define VERSION "{{version}}"
!define VERSIONWITHBUILD "{{version_with_build}}"
!define HOMEPAGE "{{homepage}}"
!define INSTALLMODE "{{install_mode}}"
!define LICENSE "{{license}}"
!define INSTALLERICON "{{installer_icon}}"
!define SIDEBARIMAGE "{{sidebar_image}}"
!define HEADERIMAGE "{{header_image}}"
!define UNINSTALLERICON "{{uninstaller_icon}}"
!define UNINSTALLERHEADERIMAGE "{{uninstaller_header_image}}"
!define MAINBINARYNAME "{{main_binary_name}}"
!define MAINBINARYSRCPATH "{{main_binary_path}}"
!define BUNDLEID "{{bundle_id}}"
!define COPYRIGHT "{{copyright}}"
!define OUTFILE "{{out_file}}"
!define ARCH "{{arch}}"
!define ADDITIONALPLUGINSPATH "{{additional_plugins_path}}"
!define ALLOWDOWNGRADES "{{allow_downgrades}}"
!define DISPLAYLANGUAGESELECTOR "{{display_language_selector}}"
!define INSTALLWEBVIEW2MODE "{{install_webview2_mode}}"
!define WEBVIEW2INSTALLERARGS "{{webview2_installer_args}}"
!define WEBVIEW2BOOTSTRAPPERPATH "{{webview2_bootstrapper_path}}"
!define WEBVIEW2INSTALLERPATH "{{webview2_installer_path}}"
!define MINIMUMWEBVIEW2VERSION "{{minimum_webview2_version}}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "{{uninstaller_sign_cmd}}"
!define ESTIMATEDSIZE "{{estimated_size}}"
!define STARTMENUFOLDER "{{start_menu_folder}}"

Var PassiveMode
Var UpdateMode
Var NoShortcutMode
Var WixMode
Var OldMainBinaryName
Var CalixPreviousDisplayName
Var CalixPinnedSource
Var CalixTaskbarDirectory
Var CalixTaskbarFind
Var CalixTaskbarFile
Var CalixPurgeCheckbox
Var CalixPurgeRetained
Var CalixRetainedParent
Var CalixRetainedPath
Var CalixInstallerTitleFont
Var CalixInstallerLabelFont
Var CalixAdvancedSetup
Var CalixProgressHeading
Var CalixSetupLogo

Name "${CALIXDISPLAYNAME}"
BrandingText "Lutein Studio"
ShowInstDetails hide
OutFile "${OUTFILE}"

; We don't actually use this value as default install path,
; it's just for nsis to append the product name folder in the directory selector
; https://nsis.sourceforge.io/Reference/InstallDir
!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${CALIXDISPLAYNAME}"
VIAddVersionKey "FileDescription" "${CALIXDISPLAYNAME}"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

# additional plugins
!addplugindir "${ADDITIONALPLUGINSPATH}"

; Uninstaller signing command
!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

; Handle install mode, `perUser`, `perMachine` or `both`
!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif

!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif

!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION RestorePreviousInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

; Installer icon
!if "${INSTALLERICON}" != ""
  !define MUI_ICON "${INSTALLERICON}"
!endif

; Installer sidebar image
!if "${SIDEBARIMAGE}" != ""
  !define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBARIMAGE}"
!endif

; Enable header images for installer and uninstaller pages when either image is configured.
!define MUI_HEADERIMAGE_RIGHT
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!else if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!endif

; Installer header image
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_BITMAP "${HEADERIMAGE}"
!endif

; Uninstaller header image
!if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_UNBITMAP "${UNINSTALLERHEADERIMAGE}"
!endif

; Uninstaller icon
!if "${UNINSTALLERICON}" != ""
  !define MUI_UNICON "${UNINSTALLERICON}"
!endif

; Define registry key to store installer language
!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; Installer pages, must be ordered as they appear
; 1. Welcome Page
Page custom CalixWelcome

Function CalixWelcome
  Call CalixSkipStandardPage
  !insertmacro MUI_HEADER_TEXT "시작" ""
  nsDialogs::Create 1018
  Pop $R4
  ${If} $R4 == error
    Abort
  ${EndIf}
  ${If} $CalixInstallerTitleFont == ""
    CreateFont $CalixInstallerTitleFont "${CALIX_SETUP_FONT_FACE}" 21 650
    CreateFont $CalixInstallerLabelFont "${CALIX_SETUP_FONT_FACE}" 9 600
  ${EndIf}

  ${NSD_CreateLabel} 0 5u 100% 77u ""
  Pop $0
  SetCtlColors $0 F0F6FF 14233D
  ${NSD_CreateLabel} 12u 14u 80% 12u "WINDOWS"
  Pop $0
  SendMessage $0 ${WM_SETFONT} $CalixInstallerLabelFont 1
  SetCtlColors $0 9BF1D8 14233D
  ${NSD_CreateLabel} 11u 27u 85% 29u "Calix Aurora"
  Pop $0
  SendMessage $0 ${WM_SETFONT} $CalixInstallerTitleFont 1
  SetCtlColors $0 F0F6FF 14233D
  ${NSD_CreateLabel} 12u 61u 85% 12u "${VERSION}"
  Pop $0
  SetCtlColors $0 B5C8E1 14233D
  ${NSD_CreateLabel} 0 101u 100% 21u "다음 단계에서 설치 위치를 지정합니다."
  Pop $0
  nsDialogs::Show
FunctionEnd

; 2. License Page (if defined)
!if "${LICENSE}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !insertmacro MUI_PAGE_LICENSE "${LICENSE}"
!endif

; 3. Install mode (if it is set to `both`)
!if "${INSTALLMODE}" == "both"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !insertmacro MULTIUSER_PAGE_INSTALLMODE
!endif

; 4. Custom page to ask user if he wants to reinstall/uninstall
;    only if a previous installation was detected
Var ReinstallPageCheck
Var CalixPreviousLocation
Var CalixHasExistingData
Var CalixKeepOption
Var CalixResetOption
Var CalixPreserveOption
Var CalixResetRoaming
Var CalixResetLocal
Page custom PageReinstall PageLeaveReinstall

; Find a previous WiX installation and set $R6 to its uninstall registry key, or to "" if none.
;
; A WiX installer stores the installation info in registry
; using a UUID and so we have to loop through all keys under
; `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall`
; and check if `DisplayName` and `Publisher` keys match ${PRODUCTNAME} and ${MANUFACTURER}
;
; This has a potential issue that there maybe another installation that matches
; our ${PRODUCTNAME} and ${MANUFACTURER} but wasn't installed by our WiX installer,
; however, this should be fine since the user will have to confirm the uninstallation
; and they can chose to abort it if doesn't make sense.
Function FindWixInstall
  StrCpy $R6 ""
  StrCpy $0 0
  wix_loop:
    EnumRegKey $1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" wix_loop_done ; Exit loop if there is no more keys to loop on
    IntOp $0 $0 + 1
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "Publisher"
    StrCmp "$R0$R1" "${PRODUCTNAME}${MANUFACTURER}" 0 wix_loop
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "UninstallString"
    ${StrCase} $R1 $R0 "L"
    ${StrLoc} $R0 $R1 "msiexec" ">"
    StrCmp $R0 0 0 wix_loop_done
    StrCpy $R6 "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1"
  wix_loop_done:
FunctionEnd

Function PageReinstall
  Call CalixSkipStandardPage
  StrCpy $CalixPreviousLocation ""
  StrCpy $CalixHasExistingData 0
  Call FindWixInstall
  StrCpy $WixMode 0
  ${If} $R6 != ""
    StrCpy $WixMode 1
  ${Else}
    Call CalixResolveInstallLocation
    StrCpy $CalixPreviousLocation $4
  ${EndIf}
  ${If} ${FileExists} "$APPDATA\LutteLaurent\Calix"
  ${OrIf} ${FileExists} "$LOCALAPPDATA\${BUNDLEID}"
    StrCpy $CalixHasExistingData 1
  ${EndIf}
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "기존 설치 발견" "이전 버전과 데이터 처리 방식 선택"
  nsDialogs::Create 1018
  Pop $R4
  ${If} $R4 == error
    Abort
  ${EndIf}
  ${NSD_CreateRadioButton} 0 12u 100% 14u "데이터 유지, 이전 버전 삭제"
  Pop $CalixPreserveOption
  ${NSD_CreateRadioButton} 0 42u 100% 14u "데이터 초기화, 새로 설치"
  Pop $CalixResetOption
  ${NSD_CreateRadioButton} 0 72u 100% 14u "이전 버전도 보관"
  Pop $CalixKeepOption
  ${NSD_CreateLabel} 12u 90u 95% 18u "새 버전은 별도 폴더에 설치하고 기존 데이터를 공유합니다."
  Pop $R3
  ${If} $CalixPreviousLocation == ""
    EnableWindow $CalixKeepOption 0
    EnableWindow $R3 0
  ${EndIf}
  ${If} $CalixHasExistingData = 0
    EnableWindow $CalixResetOption 0
  ${EndIf}
  ${If} $ReinstallPageCheck = 2
    ${NSD_Check} $CalixResetOption
  ${ElseIf} $ReinstallPageCheck = 3
    ${NSD_Check} $CalixKeepOption
  ${Else}
    ${NSD_Check} $CalixPreserveOption
  ${EndIf}
  ${NSD_CreateCheckbox} 0 115u 100% 14u "보관된 이전 버전도 정리"
  Pop $CalixPurgeCheckbox
  ${If} $CalixPurgeRetained = 1
    ${NSD_Check} $CalixPurgeCheckbox
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function PageLeaveReinstall
  StrCpy $ReinstallPageCheck 1
  StrCpy $CalixPurgeRetained 0
  ${NSD_GetState} $CalixPurgeCheckbox $0
  ${If} $0 = ${BST_CHECKED}
    StrCpy $CalixPurgeRetained 1
  ${EndIf}
  ${NSD_GetState} $CalixResetOption $0
  ${If} $0 = ${BST_CHECKED}
    MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "일정, 학점, 일기, 설정과 비밀번호가 삭제됩니다. 복구할 수 없습니다. 계속하시겠습니까?" IDYES calix_reset_confirmed
    Abort
    calix_reset_confirmed:
    StrCpy $ReinstallPageCheck 2
    Return
  ${EndIf}
  ${NSD_GetState} $CalixKeepOption $0
  ${If} $0 = ${BST_CHECKED}
    StrCpy $ReinstallPageCheck 3
    StrCpy $CalixPurgeRetained 0
  ${EndIf}
FunctionEnd

Function CalixRemovePreviousInstallation
    ClearErrors

    ${If} $WixMode = 1
      ReadRegStr $R1 HKLM "$R6" "UninstallString"
      ExecWait '$R1' $0
    ${Else}
      Call CalixResolveInstallLocation
      ${If} $4 == ""
        MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
        SetErrorLevel 2
        Quit
      ${EndIf}
      ; Upgrades call the package worker directly, independently of the Windows Apps entry.
      ${If} ${FileExists} "$4\calix-remove-core.exe"
        ExecWait '"$4\calix-remove-core.exe" /S /P /UPDATE _?=$4' $0
      ${Else}
        ; Earlier versions use the NSIS uninstaller as their entry point.
        ExecWait '"$4\uninstall.exe" /S /P /UPDATE _?=$4' $0
      ${EndIf}
    ${EndIf}

    ${IfThen} ${Errors} ${|} StrCpy $0 2 ${|} ; ExecWait failed, set fake exit code

    ${If} $0 = 0
    ${AndIf} $WixMode = 0
    ${AndIf} ${FileExists} "$4\${MAINBINARYNAME}.exe"
      StrCpy $0 2
    ${EndIf}
    ${If} $0 <> 0
      ; User cancelled wix uninstaller? return to select un/reinstall page
      ${If} $WixMode = 1
      ${AndIf} $0 = 1602
        SetErrorLevel 2
        Quit
      ${EndIf}

      ; User cancelled NSIS uninstaller? return to select un/reinstall page
      ${If} $0 = 1
        SetErrorLevel 2
        Quit
      ${EndIf}

      ; Other errors? show generic error message and return to select un/reinstall page
      MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
      SetErrorLevel 2
      Quit
    ${EndIf}

    ; The NSIS uninstaller was run in place (`_?=`), so it cannot delete itself
    ; and the install directory, clean them up here once the uninstall succeeded
    ; https://nsis.sourceforge.io/Docs/Chapter3.html#:~:text=path%20contains%20spaces.-,3.2.3%20Examples,-installer.exe%20/NCRC
    ${If} $WixMode = 0
    ${AndIf} $4 != ""
      ; The frozen update launcher exits just after starting Setup.
      ; Give Windows time to release its executable before removing the runtime.
      StrCpy $1 20
      ${DoWhile} ${FileExists} "$4\calix-engine.exe"
        Delete "$4\calix-engine.exe"
        ${IfNot} ${FileExists} "$4\calix-engine.exe"
          ${ExitDo}
        ${EndIf}
        IntOp $1 $1 - 1
        ${If} $1 = 0
          ${ExitDo}
        ${EndIf}
        Sleep 250
      ${Loop}
      ${If} ${FileExists} "$4\calix-engine.exe"
        MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
        SetErrorLevel 2
        Quit
      ${EndIf}
      ; Old uninstallers only remove the files listed in their bundle.
      ; _internal is the packaged engine runtime. Leave other files alone.
      Push "$4\_internal"
      Call CalixRemoveTree
      Delete "$4\uninstall.exe"
      Delete "$4\calix-remove-core.exe"
      ${If} ${FileExists} "$4\_internal"
      ${OrIf} ${FileExists} "$4\calix-remove-core.exe"
      ${OrIf} ${FileExists} "$4\uninstall.exe"
        MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
        SetErrorLevel 2
        Quit
      ${EndIf}
      RMDir "$4"
    ${EndIf}
FunctionEnd

; 5. Choose install directory page
Function CalixDirectoryPage
  ${If} $ReinstallPageCheck = 3
    Abort
  ${EndIf}
  Call CalixSkipStandardPage
FunctionEnd
!define MUI_PAGE_CUSTOMFUNCTION_PRE CalixDirectoryPage
!define MUI_PAGE_HEADER_TEXT "설치 위치"
!define MUI_PAGE_HEADER_SUBTEXT "Calix Aurora를 설치할 폴더를 선택하세요."
!define MUI_DIRECTORYPAGE_TEXT_TOP "설치 위치 변경은 ‘찾아보기’를 선택하세요."
!insertmacro MUI_PAGE_DIRECTORY

; 6. Start menu shortcut page
Var AppStartMenuFolder
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE CalixSkipStandardPage
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; 7. Installation page
!define MUI_PAGE_HEADER_TEXT "Calix Aurora 설치 중"
!define MUI_PAGE_HEADER_SUBTEXT "설치 중에는 창을 닫지 마세요."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW CalixInstallProgress
!insertmacro MUI_PAGE_INSTFILES

!macro CalixHideSetupControl id
  GetDlgItem $2 $HWNDPARENT ${id}
  ShowWindow $2 ${SW_HIDE}
!macroend

Function CalixInstallProgress
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1004
  ${If} $1 == 0
    Return
  ${EndIf}
  System::Call 'uxtheme::SetWindowTheme(p r1, w "", w "")'
  SendMessage $1 0x409 0 0x00AE7751
  SendMessage $1 0x2001 0 0x00F1EEE9
  ${If} $CalixAdvancedSetup = 1
    Return
  ${EndIf}

  ; Use the native install page for real progress, with one flat Calix surface.
  System::Call '*(&i4 0,&i4 0,&i4 0,&i4 0)p.r2'
  System::Call 'user32::GetClientRect(p $HWNDPARENT, p r2)'
  System::Call '*$2(&i4,&i4,&i4 .r3,&i4 .r4)'
  System::Free $2
  ${If} $3 < 100
  ${OrIf} $4 < 100
    Return
  ${EndIf}
  System::Call 'user32::MoveWindow(p r0, i 0, i 0, i r3, i r4, i 1)'
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i 0, i 0, i 3)'
  System::Call 'user32::CreateWindowExW(i 0, w "Static", w "", i 0x50000006, i 0, i 0, i r3, i r4, p r0, p 0, p 0, p 0)p.r2'
  System::Call 'user32::SetWindowPos(p r2, p 1, i 0, i 0, i 0, i 0, i 3)'
  GetDlgItem $2 $0 1006
  ShowWindow $2 ${SW_HIDE}
  GetDlgItem $2 $0 1027
  ShowWindow $2 ${SW_HIDE}
  GetDlgItem $2 $0 1016
  ShowWindow $2 ${SW_HIDE}
  !insertmacro CalixHideSetupControl 1
  !insertmacro CalixHideSetupControl 2
  !insertmacro CalixHideSetupControl 3
  !insertmacro CalixHideSetupControl 1028
  !insertmacro CalixHideSetupControl 1034
  !insertmacro CalixHideSetupControl 1035
  !insertmacro CalixHideSetupControl 1036
  !insertmacro CalixHideSetupControl 1037
  !insertmacro CalixHideSetupControl 1038
  !insertmacro CalixHideSetupControl 1039
  !insertmacro CalixHideSetupControl 1046
  !insertmacro CalixHideSetupControl 1256

  IntOp $5 $3 * 14
  IntOp $5 $5 / 100
  IntOp $6 $3 - $5
  IntOp $6 $6 - $5
  IntOp $7 $4 * 47
  IntOp $7 $7 / 100
  IntOp $8 $4 / 56
  System::Call 'user32::MoveWindow(p r1, i r5, i r7, i r6, i r8, i 1)'
  System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i 0, i 0, i 0, i 0x53)'

  IntOp $7 $4 * 33
  IntOp $7 $7 / 100
  IntOp $8 $4 / 9
  System::Call 'user32::CreateWindowExW(i 0, w "Static", w "설치 중", i 0x50000001, i r5, i r7, i r6, i r8, p r0, p 0, p 0, p 0)p.r2'
  StrCpy $CalixProgressHeading $2
  CreateFont $CalixInstallerTitleFont "${CALIX_SETUP_FONT_FACE}" 13 600
  SendMessage $2 ${WM_SETFONT} $CalixInstallerTitleFont 1
  SetCtlColors $2 13283B FFFFFF

  ; Center the application logo above the bottom edge at the current DPI.
  System::Call 'user32::GetDpiForWindow(p $HWNDPARENT)i.r9'
  IntOp $8 $9 * 32
  IntOp $8 $8 / 96
  IntOp $7 $9 * 23
  IntOp $7 $7 / 96
  IntOp $7 $4 - $7
  IntOp $7 $7 - $8
  IntOp $5 $3 - $8
  IntOp $5 $5 / 2
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\calix-setup.ico", i 1, i r8, i r8, i 0x10)p.s'
  Pop $CalixSetupLogo
  ${If} $CalixSetupLogo != 0
    System::Call 'user32::CreateWindowExW(i 0, w "Static", w "", i 0x50000003, i r5, i r7, i r8, i r8, p r0, p 0, p 0, p 0)p.r2'
    SendMessage $2 0x172 1 $CalixSetupLogo
  ${EndIf}

FunctionEnd

; 8. Finish page
;
; Don't auto jump to finish page after installation page,
; because the installation page has useful info that can be used debug any issues with the installer.
!define MUI_FINISHPAGE_NOAUTOCLOSE
!define MUI_FINISHPAGE_TITLE "설치 완료"
!define MUI_FINISHPAGE_TEXT "Calix Aurora ${VERSION}"
!define MUI_FINISHPAGE_RUN_TEXT "Calix Aurora 열기"
; Use show readme button in the finish page as a button create a desktop shortcut
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(createDesktop)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateOrUpdateDesktopShortcut
; Show run app after installation.
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION RunMainBinary
!define MUI_PAGE_CUSTOMFUNCTION_PRE CalixSkipStandardPage
!insertmacro MUI_PAGE_FINISH

Function RunMainBinary
  StrCpy $R0 ""
  Call CalixLaunch
FunctionEnd

Function CalixLaunch
  SetOutPath "$INSTDIR"
  !if "${INSTALLMODE}" == "currentUser"
    ExecShell "open" "$INSTDIR\${MAINBINARYNAME}.exe" "$R0" SW_SHOWNORMAL
  !else
    nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$R0"
  !endif
FunctionEnd

; No wizard: the Tauri executable handles all interactive states.
; The file-removal worker runs silently, including during an upgrade.

;Languages
; PageReinstall reads the misspelled `choowHowToInstall` as a fallback, and makensis warns
; about a language string that is read but never set, so default it to an empty string for
; every language. This runs before the language files are included, so a custom language
; file that only defines the old spelling overrides the default and the fallback shows its
; text. `0` as the language id means the language inserted right above.
; TODO: remove the `choowHowToInstall` fallback in a future major version
{{#each languages}}
!insertmacro MUI_LANGUAGE "{{this}}"
LangString choowHowToInstall 0 ""
{{/each}}
!insertmacro MUI_RESERVEFILE_LANGDLL
{{#each language_files}}
  !include "{{this}}"
{{/each}}

Function .onInit
  ${GetOptions} $CMDLINE "/OPTIONS" $CalixAdvancedSetup
  ${IfNot} ${Errors}
    StrCpy $CalixAdvancedSetup 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $CMDLINE "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}

  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  ${IfNot} ${Silent}
    InitPluginsDir
    File "/oname=$PLUGINSDIR\calix-setup.ttf" "${CALIX_SETUP_FONT}"
    File "/oname=$PLUGINSDIR\calix-setup-font-OFL.txt" "${CALIX_SETUP_FONT_LICENSE}"
    File "/oname=$PLUGINSDIR\calix-setup.ico" "${INSTALLERICON}"
    System::Call 'gdi32::AddFontResourceExW(w "$PLUGINSDIR\calix-setup.ttf", i 0x10, p 0)'
  ${EndIf}

  !insertmacro SetContext

  ${If} $INSTDIR == "${PLACEHOLDER_INSTALL_DIR}"
    ; Set default install location
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif

    Call RestorePreviousInstallLocation
  ${EndIf}


  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  ; Abort downgrades if they are disabled, in the modes that skip the reinstall page choice:
  ; silent, passive and update
  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
  ${OrIf} $CalixAdvancedSetup <> 1
    ; Compare with the same installation the reinstall page would: a WiX one first
    Call FindWixInstall
    ${If} $R6 != ""
      ReadRegStr $R0 HKLM "$R6" "DisplayVersion"
    ${Else}
      ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $R0
    Pop $R0
    ; If downgrading
    ${If} $R0 = -1
      ${If} ${Silent}
        System::Call 'kernel32::AttachConsole(i -1)i.r0'
        ${If} $0 <> 0
          System::Call 'kernel32::GetStdHandle(i -11)i.r0'
          System::call 'kernel32::SetConsoleTextAttribute(i r0, i 0x0004)' ; set red color
          FileWrite $0 "$(silentDowngrades)"
        ${EndIf}
      ${Else}
        MessageBox MB_ICONSTOP "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif
FunctionEnd

Function CalixSetupGuiInit
  ${If} $CalixAdvancedSetup = 1
    Return
  ${EndIf}
  ; The compact progress window does not show the standard caption or system menu.
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16)i.r0'
  IntOp $0 $0 & 0xFF34FFFF
  IntOp $0 $0 | 0x00800000
  System::Call 'user32::SetWindowLongW(p $HWNDPARENT, i -16, i r0)'
  System::Call 'user32::SetMenu(p $HWNDPARENT, p 0)'
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i 0, i 0, i 0, i 0, i 0x37)'
FunctionEnd

Function .onGUIEnd
  ${If} $CalixSetupLogo != ""
  ${AndIf} $CalixSetupLogo != 0
    System::Call 'user32::DestroyIcon(p $CalixSetupLogo)'
  ${EndIf}
  System::Call 'gdi32::RemoveFontResourceExW(w "$PLUGINSDIR\calix-setup.ttf", i 0x10, p 0)'
FunctionEnd

Section WebView2
  !insertmacro CalixSetupPhase "runtime"
  ; Check if Webview2 is already installed and skip this section
  ${If} ${RunningX64}
    ReadRegStr $4 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${Else}
    ReadRegStr $4 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $4 == ""
    ReadRegStr $4 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}

  ${If} $4 == ""
    ; Webview2 installation
    ;
    ; Skip if updating
    ${If} $UpdateMode <> 1
      !if "${INSTALLWEBVIEW2MODE}" == "downloadBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        DetailPrint "$(webview2Downloading)"
        NSISdl::download "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Pop $0
        ${If} $0 == "success"
          DetailPrint "$(webview2DownloadSuccess)"
        ${Else}
          DetailPrint "$(webview2DownloadError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif

      !if "${INSTALLWEBVIEW2MODE}" == "embedBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebview2Setup.exe" "${WEBVIEW2BOOTSTRAPPERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif

      !if "${INSTALLWEBVIEW2MODE}" == "offlineInstaller"
        Delete "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe" "${WEBVIEW2INSTALLERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        Goto install_webview2
      !endif

      Goto webview2_done

      install_webview2:
        DetailPrint "$(installingWebview2)"
        ; $6 holds the path to the webview2 installer
        ExecWait "$6 ${WEBVIEW2INSTALLERARGS} /install" $1
        ${If} $1 = 0
          DetailPrint "$(webview2InstallSuccess)"
        ${Else}
          DetailPrint "$(webview2InstallError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
      webview2_done:
    ${EndIf}
  ${Else}
    !if "${MINIMUMWEBVIEW2VERSION}" != ""
      ${VersionCompare} "${MINIMUMWEBVIEW2VERSION}" "$4" $R0
      ${If} $R0 = 1
        update_webview:
          DetailPrint "$(installingWebview2)"
          ${If} ${RunningX64}
            ReadRegStr $R1 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate" "path"
          ${Else}
            ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 == ""
            ReadRegStr $R1 HKCU "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 != ""
            ; Chromium updater docs: https://source.chromium.org/chromium/chromium/src/+/main:docs/updater/user_manual.md
            ; Modified from "HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Microsoft EdgeWebView\ModifyPath"
            ExecWait `"$R1" /install appguid=${WEBVIEW2APPGUID}&needsadmin=true` $1
            ${If} $1 = 0
              DetailPrint "$(webview2InstallSuccess)"
            ${Else}
              MessageBox MB_ICONEXCLAMATION|MB_ABORTRETRYIGNORE "$(webview2InstallError)" IDIGNORE ignore IDRETRY update_webview
              Quit
              ignore:
            ${EndIf}
          ${EndIf}
      ${EndIf}
    !endif
  ${EndIf}
SectionEnd

; Register "Open with" choices for reflowable documents. Keep the user's defaults.
!macro CalixTextReader Ext Kind
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.${Kind}" "" "${Kind} 문서"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.${Kind}\Application" "ApplicationName" "Calix Interpreter"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.${Kind}\Application" "ApplicationIcon" "$\"$INSTDIR\Calix-Interpreter.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.${Kind}\DefaultIcon" "" "$\"$INSTDIR\Calix-Interpreter.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.${Kind}\shell\open\command" "" "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
  WriteRegStr SHCTX "Software\Classes\Applications\Calix-Interpreter.exe\SupportedTypes" ".${Ext}" ""
  WriteRegStr SHCTX "Software\Classes\.${Ext}\OpenWithProgids" "Calix.Interpreter.${Kind}" ""
!macroend

!macro CalixRemoveTextReader Ext Kind
  ReadRegStr $R7 SHCTX "Software\Classes\Calix.Interpreter.${Kind}\shell\open\command" ""
  ${If} $R7 == "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
    DeleteRegValue SHCTX "Software\Classes\.${Ext}\OpenWithProgids" "Calix.Interpreter.${Kind}"
    DeleteRegKey SHCTX "Software\Classes\Calix.Interpreter.${Kind}"
  ${EndIf}
!macroend

!macro CalixCheckInterpreter FreePath
  ; Stop before touching shared Qt files if a reading window is still open.
  ${If} ${FileExists} "${FreePath}\Calix-Interpreter.exe"
    System::Call 'kernel32::CreateFileW(w "${FreePath}\Calix-Interpreter.exe",i 0x40000000,i 7,p 0,i 3,i 0,p 0) p .r8'
    ${If} $8 == -1
      MessageBox MB_ICONEXCLAMATION|MB_OK "Calix Interpreter 창을 닫은 뒤 다시 실행하세요." /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r8)'
  ${EndIf}
!macroend

Section Install
  !insertmacro CalixSetupPhase "checking"
  ReadRegStr $CalixPreviousDisplayName SHCTX "${UNINSTKEY}" "DisplayName"
  Call FindWixInstall
  StrCpy $WixMode 0
  ${If} $R6 != ""
    StrCpy $WixMode 1
  ${Else}
    Call CalixResolveInstallLocation
    StrCpy $CalixPreviousLocation $4
  ${EndIf}
  ${If} $CalixPreviousLocation != ""
    !insertmacro CalixCheckInterpreter "$CalixPreviousLocation"
  ${EndIf}
  ${If} $ReinstallPageCheck = 3
    Call CalixChooseSideBySideLocation
  ${ElseIf} $WixMode = 1
  ${OrIf} $CalixPreviousLocation != ""
    ; In-app updates must remove obsolete bundle files too. The old
    ; uninstaller receives /UPDATE to preserve user data and shortcuts.
    Call CalixRemovePreviousInstallation
  ${EndIf}
  ${If} $ReinstallPageCheck = 2
    ; The fresh installation cannot live inside a directory being reset.
    GetFullPathName $0 "$INSTDIR\."
    StrCpy $0 "$0\"
    StrCpy $1 "$APPDATA\LutteLaurent\Calix\"
    StrLen $2 $1
    StrCpy $3 $0 $2
    ${If} $3 == $1
      Goto calix_reset_install_path_invalid
    ${EndIf}
    StrCpy $1 "$LOCALAPPDATA\${BUNDLEID}\"
    StrLen $2 $1
    StrCpy $3 $0 $2
    ${If} $3 == $1
      calix_reset_install_path_invalid:
      MessageBox MB_ICONEXCLAMATION "데이터 폴더와 다른 위치에 설치하세요."
      SetErrorLevel 2
      Quit
    ${EndIf}
  ${EndIf}
  SetOutPath $INSTDIR

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  !insertmacro CalixSetupPhase "installing"

  ; Copy main executable
  File "${MAINBINARYSRCPATH}"

  ; Copy resources
  {{#each resources_dirs}}
    CreateDirectory "$INSTDIR\\{{this}}"
  {{/each}}
  {{#each resources}}
    File /a "/oname={{this.[1]}}" "{{no-escape @key}}"
  {{/each}}

  ; Copy external binaries
  {{#each binaries}}
    File /a "/oname={{this}}" "{{no-escape @key}}"
  {{/each}}

  ; Offer Interpreter for PDF files without claiming the default handler.
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.PDF" "" "PDF 문서"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.PDF\Application" "ApplicationName" "Calix Interpreter"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.PDF\Application" "ApplicationIcon" "$\"$INSTDIR\Calix-Interpreter.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.PDF\DefaultIcon" "" "$\"$INSTDIR\Calix-Interpreter.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\Calix.Interpreter.PDF\shell\open\command" "" "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
  WriteRegStr SHCTX "Software\Classes\Applications\Calix-Interpreter.exe" "FriendlyAppName" "Calix Interpreter"
  WriteRegStr SHCTX "Software\Classes\Applications\Calix-Interpreter.exe\SupportedTypes" ".pdf" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Calix-Interpreter.exe\shell\open\command" "" "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "Calix.Interpreter.PDF" ""
  !insertmacro CalixTextReader "epub" "EPUB"
  !insertmacro CalixTextReader "txt" "TXT"
  !insertmacro CalixTextReader "docx" "DOCX"
  !insertmacro CalixTextReader "md" "MD"
  !insertmacro CalixTextReader "markdown" "MARKDOWN"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; Create file associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
       !insertmacro APP_ASSOCIATE "{{ext}}" "{{or association.name ext}}" "{{association-description association.description ext}}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with ${PRODUCTNAME}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
    {{/each}}
  {{/each}}

  ; Register deep links
  {{#each deep_link_protocols as |protocol| ~}}
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "URL Protocol" ""
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "" "URL:${BUNDLEID} protocol"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  {{/each}}

  ${If} $ReinstallPageCheck = 2
    Call CalixResetSelectedData
  ${ElseIf} $ReinstallPageCheck = 3
    ; The preserved executable is usable, but only the new install is registered.
    ClearErrors
    Rename "$CalixPreviousLocation\uninstall.exe" "$CalixPreviousLocation\uninstall.previous"
    ${If} ${Errors}
      MessageBox MB_ICONEXCLAMATION "이전 버전을 보관하지 못했습니다."
      SetErrorLevel 2
      Quit
    ${EndIf}
  ${EndIf}

  !insertmacro CalixSetupPhase "finishing"

  ; uninstall.exe is the same Tauri binary as the setup shell.
  ClearErrors
  WriteUninstaller "$INSTDIR\calix-remove-core.exe"
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR\uninstall.exe"
  ${OrIfNot} ${FileExists} "$INSTDIR\calix-remove-core.exe"
    MessageBox MB_ICONSTOP "Calix 제거 파일을 준비하지 못했습니다. 설치기를 다시 실행하세요." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}

  ; Save $INSTDIR in registry for future installations
  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    ; Save install mode to be selected by default for the next installation such as updating
    ; or when uninstalling
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ; Only a known legacy filename may be removed. Never use a path or glob from the registry.
  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName == "Calix.exe"
  ${AndIf} "${MAINBINARYNAME}.exe" != "Calix.exe"
    Delete "$INSTDIR\Calix.exe"
  ${EndIf}

  ; Save current MAINBINARYNAME for future updates
  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"

  ; Registry information for add/remove programs
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${CALIXDISPLAYNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "QuietUninstallString" "$\"$INSTDIR\calix-remove-core.exe$\" /S"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"

  StrCpy $CalixPinnedSource $CalixPreviousLocation
  Call CalixRetargetTaskbarPins
  ${GetParent} "$INSTDIR" $CalixRetainedParent
  Call CalixMigrateRetainedVersions
  ${If} $CalixPreviousLocation != ""
    ${GetParent} "$CalixPreviousLocation" $CalixRetainedParent
    Call CalixMigrateRetainedVersions
  ${EndIf}
  StrCpy $CalixRetainedParent "$LOCALAPPDATA"
  Call CalixMigrateRetainedVersions

  ${GetSize} "$INSTDIR" "/M=calix-remove-core.exe /S=0K /G=0" $0 $1 $2
  IntOp $0 $0 + ${ESTIMATEDSIZE}
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$0"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  ${If} $NoShortcutMode != 1
    CreateShortcut "$SMPROGRAMS\Calix Interpreter.lnk" "$INSTDIR\Calix-Interpreter.exe"
  ${EndIf}
  ; Create start menu shortcut
  !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
    Call CreateOrUpdateStartMenuShortcut
  !insertmacro MUI_STARTMENU_WRITE_END

  ; Create desktop shortcut for silent and passive installers
  ; because finish page will be skipped
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ${If} $CalixProgressHeading != ""
    SendMessage $CalixProgressHeading ${WM_SETTEXT} 0 "STR:설치 완료"
  ${EndIf}

  ; The compact installer closes and launches Calix after a successful install.
  ${If} $PassiveMode = 1
  ${OrIf} $CalixAdvancedSetup <> 1
    SetAutoClose true
  ${EndIf}
SectionEnd

Function .onInstSuccess
  !insertmacro CalixSetupPhase "complete"
  ; Older app versions pass /UPDATE without /R. Relaunch them as well.
  ; Interactive Setup uses the Finish page run checkbox.
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetOptions} $CMDLINE "/R" $R0
    ${IfNot} ${Errors}
    ${OrIf} $UpdateMode = 1
      ${GetOptions} $CMDLINE "/ARGS" $R0
      Call CalixLaunch
    ${EndIf}
  ${ElseIf} $CalixAdvancedSetup <> 1
    Call RunMainBinary
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif

  ${GetParameters} $R0

  ${GetOptions} $R0 "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $R0 "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}
  ; Only act on this user's registered installation. A retained older
  ; directory must never remove a different version's files or registry entry.
  ReadRegStr $R1 SHCTX "${UNINSTKEY}" "InstallLocation"
  ${If} $R1 != '$\"$INSTDIR$\"'
  ${OrIfNot} ${FileExists} "$INSTDIR\uninstall.exe"
  ${OrIfNot} ${FileExists} "$INSTDIR\calix-remove-core.exe"
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; NSIS cleans this private staging directory after the UI exits. Run
  ; both copies outside the install folder to avoid locking either executable.
  ${IfNot} ${Silent}
  ${AndIf} $UpdateMode != 1
    SetSilent silent
    InitPluginsDir
    ClearErrors
    CopyFiles /SILENT "$INSTDIR\uninstall.exe" "$PLUGINSDIR"
    CopyFiles /SILENT "$INSTDIR\calix-remove-core.exe" "$PLUGINSDIR"
    ${IfNot} ${Errors}
      System::Call 'Kernel32::SetEnvironmentVariableW(w "CALIX_UNINSTALL_DIR", w "$INSTDIR") i.r0'
      ${If} $0 != 0
        SetOutPath "$PLUGINSDIR"
        ClearErrors
        ExecWait '"$PLUGINSDIR\uninstall.exe" /UNINSTALL' $1
        ${IfNot} ${Errors}
          SetErrorLevel $1
          Quit
        ${EndIf}
      ${EndIf}
    ${EndIf}
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(unableToUninstall)"
    SetErrorLevel 2
    Quit
  ${EndIf}
  SetSilent silent
FunctionEnd

Section Uninstall
  !insertmacro CalixCheckInterpreter "$INSTDIR"

  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  !insertmacro CalixSetupPhase "removing"

  ; Delete the app directory and its content from disk
  ; Copy main executable
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"

  ; Delete resources
  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}

  ; Delete external binaries
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}

  ; A newer side-by-side installation may already own the association and shortcut.
  !insertmacro CalixRemoveTextReader "epub" "EPUB"
  !insertmacro CalixRemoveTextReader "txt" "TXT"
  !insertmacro CalixRemoveTextReader "docx" "DOCX"
  !insertmacro CalixRemoveTextReader "md" "MD"
  !insertmacro CalixRemoveTextReader "markdown" "MARKDOWN"
  ReadRegStr $R7 SHCTX "Software\Classes\Calix.Interpreter.PDF\shell\open\command" ""
  ${If} $R7 == "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
    DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "Calix.Interpreter.PDF"
    DeleteRegKey SHCTX "Software\Classes\Calix.Interpreter.PDF"
  ${EndIf}
  ReadRegStr $R7 SHCTX "Software\Classes\Applications\Calix-Interpreter.exe\shell\open\command" ""
  ${If} $R7 == "$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\""
    DeleteRegKey SHCTX "Software\Classes\Applications\Calix-Interpreter.exe"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; Delete app associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      !insertmacro APP_UNASSOCIATE "{{ext}}" "{{or association.name ext}}"
    {{/each}}
  {{/each}}

  ; Delete deep links
  {{#each deep_link_protocols as |protocol| ~}}
    ReadRegStr $R7 SHCTX "Software\Classes\\{{protocol}}\shell\open\command" ""
    ${If} $R7 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey SHCTX "Software\Classes\\{{protocol}}"
    ${EndIf}
  {{/each}}


  ; The Tauri entry point is removed by the resource loop above.
  Delete "$INSTDIR\calix-remove-core.exe"

  {{#each resources_ancestors}}
  RMDir /REBOOTOK "$INSTDIR\\{{this}}"
  {{/each}}
  RMDir "$INSTDIR"

  ; Remove shortcuts if not updating
  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId

    !insertmacro IsShortcutTarget "$SMPROGRAMS\Calix Interpreter.lnk" "$INSTDIR\Calix-Interpreter.exe"
    Pop $R7
    ${If} $R7 == 1
      Delete "$SMPROGRAMS\Calix Interpreter.lnk"
    ${EndIf}
    ; Remove start menu shortcut
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${CALIXDISPLAYNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${CALIXDISPLAYNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${CALIXDISPLAYNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${CALIXDISPLAYNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${CALIXDISPLAYNAME}.lnk"
      Delete "$SMPROGRAMS\${CALIXDISPLAYNAME}.lnk"
    ${EndIf}

    ; Remove desktop shortcuts
    !insertmacro IsShortcutTarget "$DESKTOP\${CALIXDISPLAYNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$DESKTOP\${CALIXDISPLAYNAME}.lnk"
      Delete "$DESKTOP\${CALIXDISPLAYNAME}.lnk"
    ${EndIf}
  ${EndIf}

  ; Remove registry information for add/remove programs
  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ; Removes the Autostart entry for ${PRODUCTNAME} from the HKCU Run key if it exists.
  ; This ensures the program does not launch automatically after uninstallation if it exists.
  ; If it doesn't exist, it does nothing.
  ; We do this when not updating (to preserve the registry value on updates)
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ; Removing Calix never clears accounts, notes or the study database.

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  !insertmacro CalixSetupPhase "complete"

  ; Auto close if passive mode or updating
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

Function RestorePreviousInstallLocation
  Call CalixResolveInstallLocation
  StrCmp $4 "" +2 0
    StrCpy $INSTDIR $4
FunctionEnd

Function Skip
  Abort
FunctionEnd

Function SkipIfPassive
  ${IfThen} $PassiveMode = 1  ${|} Abort ${|}
FunctionEnd
Function CalixSkipStandardPage
  Call SkipIfPassive
  ${IfThen} $CalixAdvancedSetup <> 1 ${|} Abort ${|}
FunctionEnd

Function CreateOrUpdateStartMenuShortcut
  !if "${STARTMENUFOLDER}" != ""
    StrCpy $R1 "$SMPROGRAMS\$AppStartMenuFolder"
  !else
    StrCpy $R1 "$SMPROGRAMS"
  !endif
  Call CalixCreateShortcut
FunctionEnd

Function CreateOrUpdateDesktopShortcut
  StrCpy $R1 "$DESKTOP"
  Call CalixCreateShortcut
FunctionEnd

Function CalixCreateShortcut
  ${If} $NoShortcutMode = 1
    Return
  ${EndIf}
  StrCpy $R2 "$R1\${CALIXDISPLAYNAME}.lnk"
  StrCpy $R3 "$R1\${PRODUCTNAME}.lnk"
  ; DisplayName comes from the stable key. Construct versioned paths from
  ; validated version characters only, and only remove links to Calix.
  StrCpy $R4 $CalixPreviousDisplayName 7
  StrCpy $R5 $CalixPreviousDisplayName 1 -1
  ${If} $R4 == "Calix ("
  ${AndIf} $R5 == ")"
    StrCpy $R4 $CalixPreviousDisplayName -1 7
    ${If} $R4 != ""
      StrCpy $R5 0
      ${Do}
        StrCpy $R6 $R4 1 $R5
        ${If} $R6 == ""
          StrCpy $R3 "$R1\$CalixPreviousDisplayName.lnk"
          ${ExitDo}
        ${EndIf}
        ${StrLoc} $R7 "0123456789.-beta" "$R6" ">"
        ${If} $R7 == ""
          ${ExitDo}
        ${EndIf}
        IntOp $R5 $R5 + 1
      ${Loop}
    ${EndIf}
  ${EndIf}
  StrCpy $R4 0
  ${If} $CalixPreviousLocation != ""
    !insertmacro IsShortcutTarget "$R3" "$CalixPreviousLocation\${MAINBINARYNAME}.exe"
    Pop $R4
  ${EndIf}
  ${If} $UpdateMode = 1
  ${AndIf} $R4 <> 1
    Return
  ${EndIf}
  CreateDirectory "$R1"
  ClearErrors
  CreateShortcut "$R2" "$INSTDIR\${MAINBINARYNAME}.exe"
  ${IfNot} ${Errors}
    !insertmacro SetLnkAppUserModelId "$R2"
    ${If} $R4 = 1
    ${AndIf} $R2 != $R3
      Delete "$R3"
    ${EndIf}
  ${EndIf}
FunctionEnd

; Resolve by the stable uninstall key first. Publisher labels may change.
Function CalixChooseSideBySideLocation
  ${GetParent} "$CalixPreviousLocation" $0
  StrCpy $INSTDIR "$0\Calix ${VERSION}"
  StrCpy $1 1
  ${While} ${FileExists} "$INSTDIR"
    IntOp $1 $1 + 1
    StrCpy $INSTDIR "$0\Calix ${VERSION} ($1)"
  ${EndWhile}
FunctionEnd

Function CalixRetargetTaskbarPins
  ${If} $CalixPinnedSource == ""
    Return
  ${EndIf}
  StrCpy $CalixTaskbarDirectory "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
  ClearErrors
  FindFirst $CalixTaskbarFind $CalixTaskbarFile "$CalixTaskbarDirectory\*.lnk"
  ${IfNot} ${Errors}
    ${Do}
      ; The bundled shortcut macros overwrite $0 through $5.
      !insertmacro IsShortcutTarget "$CalixTaskbarDirectory\$CalixTaskbarFile" "$CalixPinnedSource\${MAINBINARYNAME}.exe"
      Pop $3
      ${If} $3 = 1
        ClearErrors
        CreateShortcut "$CalixTaskbarDirectory\$CalixTaskbarFile" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWNORMAL "" "${CALIXDISPLAYNAME}"
        ${IfNot} ${Errors}
          !insertmacro SetLnkAppUserModelId "$CalixTaskbarDirectory\$CalixTaskbarFile"
          System::Call 'shell32::SHChangeNotify(i 0x2000, i 5, w "$CalixTaskbarDirectory\$CalixTaskbarFile", p 0)'
        ${EndIf}
      ${EndIf}
      ClearErrors
      FindNext $CalixTaskbarFind $CalixTaskbarFile
    ${LoopUntil} ${Errors}
    FindClose $CalixTaskbarFind
  ${EndIf}
FunctionEnd

Function CalixMigrateRetainedVersions
  ${If} $CalixRetainedParent == ""
    Return
  ${EndIf}
  ClearErrors
  FindFirst $6 $7 "$CalixRetainedParent\*"
  ${If} ${Errors}
    Return
  ${EndIf}
  ${Do}
    GetFullPathName $CalixRetainedPath "$CalixRetainedParent\$7"
    GetFullPathName $8 "$INSTDIR"
    System::Call 'kernel32::GetFileAttributesW(w "$CalixRetainedPath") i .r9'
    IntOp $9 $9 & 0x410
    ${If} $7 != "."
    ${AndIf} $7 != ".."
    ${AndIf} $CalixRetainedPath != $8
    ${AndIf} $9 = 0x10
    ${AndIf} ${FileExists} "$CalixRetainedPath\uninstall.previous"
    ${AndIfNot} ${FileExists} "$CalixRetainedPath\uninstall.exe"
      ; Setup leaves this marker when the user chooses to keep a copy.
      ; Never run that old uninstaller: it would modify the current registry.
      StrCpy $CalixPinnedSource $CalixRetainedPath
      Call CalixRetargetTaskbarPins
      ${If} $CalixPurgeRetained = 1
        ${If} ${FileExists} "$CalixRetainedPath\${MAINBINARYNAME}.exe"
        ${OrIf} ${FileExists} "$CalixRetainedPath\calix-engine.exe"
          Push "$CalixRetainedPath\_internal"
          Call CalixRemoveTree
          ${IfNot} ${FileExists} "$CalixRetainedPath\_internal"
            Delete "$CalixRetainedPath\${MAINBINARYNAME}.exe"
            Delete "$CalixRetainedPath\calix-engine.exe"
            Delete "$CalixRetainedPath\Calix-Interpreter.exe"
            ${IfNot} ${FileExists} "$CalixRetainedPath\${MAINBINARYNAME}.exe"
            ${AndIfNot} ${FileExists} "$CalixRetainedPath\calix-engine.exe"
              Delete "$CalixRetainedPath\uninstall.previous"
              RMDir "$CalixRetainedPath"
            ${EndIf}
          ${EndIf}
        ${EndIf}
        ${If} ${FileExists} "$CalixRetainedPath\uninstall.previous"
          DetailPrint "정리하지 못한 이전 버전: $CalixRetainedPath"
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ClearErrors
    FindNext $6 $7
  ${LoopUntil} ${Errors}
  FindClose $6
FunctionEnd

Function CalixResetSelectedData
  ; Move both stores first so a locked profile cannot cause a partial reset.
  StrCpy $CalixResetRoaming ""
  StrCpy $CalixResetLocal ""
  ${If} ${FileExists} "$APPDATA\LutteLaurent\Calix"
    GetTempFileName $0 "$APPDATA\LutteLaurent"
    ${If} $0 == ""
      Goto calix_reset_failed
    ${EndIf}
    Delete "$0"
    ClearErrors
    Rename "$APPDATA\LutteLaurent\Calix" "$0"
    ${If} ${Errors}
      Goto calix_reset_failed
    ${EndIf}
    StrCpy $CalixResetRoaming $0
  ${EndIf}
  ${If} ${FileExists} "$LOCALAPPDATA\${BUNDLEID}"
    GetTempFileName $0 "$LOCALAPPDATA"
    ${If} $0 == ""
      Goto calix_reset_failed
    ${EndIf}
    Delete "$0"
    ClearErrors
    Rename "$LOCALAPPDATA\${BUNDLEID}" "$0"
    ${If} ${Errors}
      Goto calix_reset_failed
    ${EndIf}
    StrCpy $CalixResetLocal $0
  ${EndIf}

  ; An empty directory prevents the old BUFS database from being imported again.
  ClearErrors
  CreateDirectory "$APPDATA\LutteLaurent\Calix"
  ${If} ${Errors}
    Goto calix_reset_failed
  ${EndIf}
  ${If} $CalixResetRoaming != ""
    Push "$CalixResetRoaming"
    Call CalixRemoveTree
  ${EndIf}
  ${If} $CalixResetLocal != ""
    Push "$CalixResetLocal"
    Call CalixRemoveTree
  ${EndIf}
  ${If} ${FileExists} "$CalixResetRoaming"
  ${OrIf} ${FileExists} "$CalixResetLocal"
    MessageBox MB_ICONEXCLAMATION "데이터가 초기화되었지만 일부 이전 파일을 삭제하지 못했습니다."
    SetErrorLevel 2
    Quit
  ${EndIf}
  Return

  calix_reset_failed:
  ${If} $CalixResetRoaming != ""
    Rename "$CalixResetRoaming" "$APPDATA\LutteLaurent\Calix"
  ${EndIf}
  ${If} $CalixResetLocal != ""
    Rename "$CalixResetLocal" "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}
  MessageBox MB_ICONEXCLAMATION "데이터를 초기화하지 못했습니다. Calix를 종료한 뒤 다시 시도하세요."
  SetErrorLevel 2
  Quit
FunctionEnd

Function CalixRemoveTree
  Exch $0
  Push $1
  Push $2
  Push $3
  System::Call 'kernel32::GetFileAttributesW(w r0) i .r1'
  ${If} $1 != -1
    IntOp $2 $1 & 0x10
    ${If} $2 = 0
      Delete "$0"
    ${Else}
      ; A junction or directory symlink is removed without visiting its target.
      IntOp $2 $1 & 0x400
      ${If} $2 = 0
        ClearErrors
        FindFirst $2 $3 "$0\*"
        ${IfNot} ${Errors}
          ${Do}
            ${If} $3 != "."
            ${AndIf} $3 != ".."
              Push "$0\$3"
              Call CalixRemoveTree
            ${EndIf}
            ClearErrors
            FindNext $2 $3
          ${LoopUntil} ${Errors}
          FindClose $2
        ${EndIf}
      ${EndIf}
      RMDir "$0"
    ${EndIf}
  ${EndIf}
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

Function CalixResolveInstallLocation
  ReadRegStr $4 SHCTX "${UNINSTKEY}" "InstallLocation"
  Call CalixValidateInstallLocation
  ${If} $4 == ""
    ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
    Call CalixValidateInstallLocation
  ${EndIf}
  ${If} $4 == ""
    ReadRegStr $4 SHCTX "Software\Lutté Laurent\Calix" ""
    Call CalixValidateInstallLocation
  ${EndIf}
FunctionEnd
Function CalixValidateInstallLocation
  Push $0
  StrCpy $0 $4 1
  ${If} $0 == '$\"'
    StrCpy $0 $4 1 -1
    ${If} $0 == '$\"'
      StrCpy $4 $4 -1 1
    ${Else}
      StrCpy $4 ""
    ${EndIf}
  ${EndIf}
  ${If} $4 != ""
    ${GetRoot} "$4" $0
    ${If} $0 == ""
    ${OrIf} $4 == $0
    ${OrIf} $4 == "$0\"
      StrCpy $4 ""
    ${ElseIfNot} ${FileExists} "$4\uninstall.exe"
      StrCpy $4 ""
    ${EndIf}
  ${EndIf}
  Pop $0
FunctionEnd
