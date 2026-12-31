; Internal payload for the Aurora preview Tauri maintenance shell.
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
!include "config.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCT}"
!define DEST "$LOCALAPPDATA\Programs\${PRODUCT}"
!define BETA_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${BETA_PRODUCT}"
!define BETA_DEST "$LOCALAPPDATA\Programs\${BETA_PRODUCT}"
!define WEBVIEW2 "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
Name "${PRODUCT}"
OutFile "payload.exe"
InstallDir "${DEST}"
Icon "${ICON}"
UninstallIcon "${ICON}"
VIProductVersion "${NUMVERSION}"
VIAddVersionKey "ProductName" "${PRODUCT}"
VIAddVersionKey "FileDescription" "${PRODUCT} Setup"
VIAddVersionKey "CompanyName" "Lutein Studio"
VIAddVersionKey "LegalCopyright" "Lutein Studio"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
CRCCheck force
; Deflate each file independently so setup need not decompress the archive twice.
SetCompressor zlib
SilentInstall silent
SilentUnInstall normal
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow
Var Stage
Var Previous
Var Existing
Var PhaseLog
Var DeskLink
Var StartLink
Var NewDesk
Var NewStart
Var MemoriaLink
Var NewMemoria
Var OldVersion
Var OldSize
Var OldHandoffSHA
Var Failure
Var BaseKey
Var Destination

!macro Fail code
  SetErrorLevel ${code}
  Quit
!macroend

!macro Phase state
  ${If} $PhaseLog != ""
    ClearErrors
    FileOpen $8 "$PhaseLog" a
    ${IfNot} ${Errors}
      FileSeek $8 0 END
      FileWrite $8 "${state}$\r$\n"
      FileClose $8
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro RejectLink path
  System::Call 'kernel32::GetFileAttributesW(w "${path}") i.r8'
  ${If} $8 != -1
    IntOp $8 $8 & 0x400
    ${If} $8 != 0
      !insertmacro Fail 16
    ${EndIf}
  ${EndIf}
!macroend

!macro Init
  SetRegView 64
  SetShellVarContext current
  ReadEnvStr $PhaseLog CALIX_SETUP_STATUS
  !insertmacro RejectLink "$LOCALAPPDATA\Programs"
  ; Fresh installs use the release folder. Upgrades retain existing pinned
  ; targets. Neither an arbitrary registry path nor /D can select a folder.
  StrCpy $BaseKey "${KEY}"
  StrCpy $Destination "${DEST}"
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  ReadRegStr $1 HKCU "${BETA_KEY}" "InstallLocation"
  ${If} $1 != ""
    ReadRegStr $2 HKCU "${BETA_KEY}" "DisplayName"
    ReadRegStr $3 HKCU "${BETA_KEY}" "Publisher"
    ReadRegStr $4 HKCU "${BETA_KEY}" "DisplayVersion"
    StrCpy $4 $4 11
    ${If} $0 != ""
    ${OrIf} $1 != '$\"${BETA_DEST}$\"'
    ${OrIf} $2 != "${BETA_PRODUCT}"
    ${OrIf} $3 != "Lutein Studio"
    ${OrIf} $4 != "2.0.0-beta."
      !insertmacro Fail 16
    ${EndIf}
    StrCpy $BaseKey "${BETA_KEY}"
    StrCpy $Destination "${BETA_DEST}"
  ${ElseIf} $0 == '$\"${BETA_DEST}$\"'
    StrCpy $Destination "${BETA_DEST}"
  ${EndIf}
  !insertmacro RejectLink "$Destination"
  ClearErrors
  !ifdef QA
    StrCpy $DeskLink "$LOCALAPPDATA\Programs\${PRODUCT} desktop.lnk"
    StrCpy $StartLink "$LOCALAPPDATA\Programs\${PRODUCT} start.lnk"
    StrCpy $MemoriaLink "$LOCALAPPDATA\Programs\${PRODUCT} Memoria.lnk"
  !else
    StrCpy $DeskLink "$DESKTOP\${PRODUCT}.lnk"
    StrCpy $StartLink "$SMPROGRAMS\${PRODUCT}.lnk"
    StrCpy $MemoriaLink "$SMPROGRAMS\Calix Memoria.lnk"
  !endif
!macroend

!macro VerifyInstallation
  ReadRegStr $0 HKCU "$BaseKey" "InstallLocation"
  ReadRegStr $1 HKCU "$BaseKey" "AppId"
  ${If} $INSTDIR != "$Destination"
  ${OrIf} $0 != '$\"$INSTDIR$\"'
  ${OrIf} $1 != "${ID}"
    !insertmacro Fail 16
  ${EndIf}
  !insertmacro RejectLink "$INSTDIR\aurora-preview.id"
  !insertmacro RejectLink "$INSTDIR\uninstall.exe"
  !insertmacro RejectLink "$INSTDIR\calix-remove-core.exe"
  StrCpy $R9 "$INSTDIR"
  !include "check.nsh"
  StrCpy $1 ""
  ClearErrors
  FileOpen $0 "$INSTDIR\aurora-preview.id" r
  ${IfNot} ${Errors}
    FileRead $0 $1
    FileClose $0
  ${EndIf}
  ${If} $1 != "${ID}"
    !insertmacro Fail 16
  ${EndIf}
!macroend

; A running application, open PDF or active engine must not be killed or replaced.
!macro CheckBusy file
  !insertmacro RejectLink "$INSTDIR\${file}"
  ${If} ${FileExists} "$INSTDIR\${file}"
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${file}", i 0x40000000, i 7, p 0, i 3, i 0, p 0) p.r0'
    ${If} $0 P= -1
      !insertmacro Fail 13
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r0)'
  ${EndIf}
!macroend

!macro CheckApps
  !insertmacro CheckBusy "Calix.exe"
  !insertmacro CheckBusy "calix-engine.exe"
  !insertmacro CheckBusy "Calix-Interpreter.exe"
  !insertmacro CheckBusy "Calix-Memoria.exe"
  !insertmacro CheckBusy "_internal\memoria\memoria-core.exe"
!macroend

!macro AddLink path flag
  ${IfNot} ${FileExists} "${path}"
    ClearErrors
    CreateShortCut "${path}" "$INSTDIR\Calix.exe" "" "$INSTDIR\Calix.exe" 0 SW_SHOWNORMAL "" "${PRODUCT}"
    IfErrors rollback
    StrCpy ${flag} 1
  ${EndIf}
!macroend
!macro RecordLink path flag kind
  ${If} ${flag} == 1
    GetFileTime "${path}" $0 $1
    WriteRegStr HKCU "${KEY}" "${kind}Timestamp" "$0:$1"
  ${EndIf}
!macroend
!macro RemoveLink path kind
  ReadRegStr $2 HKCU "$BaseKey" "${kind}Timestamp"
  ${If} $2 != ""
  ${AndIf} ${FileExists} "${path}"
    GetFileTime "${path}" $0 $1
    ${If} $2 == "$0:$1"
      Delete "${path}"
    ${EndIf}
  ${EndIf}
!macroend

; Generated statements never include /r or wildcards. Extra files survive removal.
Function EraseOwnedFiles
  !include "clean.nsh"
FunctionEnd

Section "Preview"
  !insertmacro Init
  StrCpy $INSTDIR "$Destination"
  !insertmacro Phase "runtime"
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    !insertmacro Fail 10
  ${EndIf}
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${WEBVIEW2}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "SOFTWARE\${WEBVIEW2}" "pv"
  ${EndIf}
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\${WEBVIEW2}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    !insertmacro Fail 11
  ${EndIf}
  !insertmacro Phase "checking"
  StrCpy $Existing 0
  StrCpy $NewDesk 0
  StrCpy $NewStart 0
  ClearErrors
  CreateDirectory "$LOCALAPPDATA\Programs"
  IfErrors diskError
  System::Call 'kernel32::GetFileAttributesW(w "$INSTDIR") i.r8'
  ${If} $8 != -1
    !insertmacro VerifyInstallation
    !insertmacro CheckApps
    !insertmacro CheckBusy "uninstall.exe"
    !insertmacro CheckBusy "calix-remove-core.exe"
    !include "known.nsh"
    ReadRegStr $OldVersion HKCU "$BaseKey" "DisplayVersion"
    ReadRegDWORD $OldSize HKCU "$BaseKey" "EstimatedSize"
    ReadRegStr $OldHandoffSHA HKCU "$BaseKey" "HandoffSHA256"
    ClearErrors
    StrCpy $Existing 1
  ${Else}
    ClearErrors
    ReadRegStr $0 HKCU "$BaseKey" "InstallLocation"
    ${IfNot} ${Errors}
      !insertmacro Fail 12
    ${EndIf}
    ${If} ${FileExists} "$DeskLink"
    ${OrIf} ${FileExists} "$StartLink"
      !insertmacro Fail 12
    ${EndIf}
  ${EndIf}

  ; Stage all files on the destination volume. Never extract over a running app.
  !insertmacro Phase "installing"
  GetTempFileName $Stage "$LOCALAPPDATA\Programs"
  IfErrors diskError
  Delete "$Stage"
  IfErrors diskError
  System::Call 'kernel32::CreateDirectoryW(w "$Stage", p 0) i.r0'
  ${If} $0 == 0
    Goto diskError
  ${EndIf}
  ClearErrors
  SetOverwrite on
  SetOutPath "$Stage"
  File /oname=uninstall.exe "maintenance.exe"
  IfErrors abandon
  FileOpen $0 "$Stage\aurora-preview.id" w
  IfErrors abandon
  FileWrite $0 "${ID}"
  FileClose $0
  IfErrors abandon
  !include "copy.nsh"
  IfErrors abandon
  SetOutPath "$Stage"
  WriteUninstaller "$Stage\calix-remove-core.exe"
  IfErrors abandon
  SetOutPath "$TEMP"
  IfErrors abandon
  !insertmacro Phase "finishing"
  ${If} $Existing == 1
    GetTempFileName $Previous "$LOCALAPPDATA\Programs"
    IfErrors abandon
    Delete "$Previous"
    IfErrors abandon
    Rename "$INSTDIR" "$Previous"
    IfErrors abandon
  ${EndIf}
  ClearErrors
  Rename "$Stage" "$INSTDIR"
  ${If} ${Errors}
    ${If} $Existing == 1
      Rename "$Previous" "$INSTDIR"
    ${EndIf}
    Goto abandon
  ${EndIf}
  StrCpy $Failure 15
  SetOutPath "$INSTDIR"
  IfErrors rollback
  !insertmacro AddLink "$DeskLink" $NewDesk
  !insertmacro AddLink "$StartLink" $NewStart
  ${IfNot} ${FileExists} "$MemoriaLink"
    ClearErrors
    CreateShortCut "$MemoriaLink" "$INSTDIR\Calix-Memoria.exe" "" "$INSTDIR\Calix-Memoria.exe" 0 SW_SHOWNORMAL "" "Calix Memoria"
    IfErrors rollback
    StrCpy $NewMemoria 1
  ${EndIf}
  ClearErrors
  WriteRegStr HKCU "${KEY}" "AppId" "${ID}"
  WriteRegStr HKCU "${KEY}" "InstallLocation" '$\"$INSTDIR$\"'
  WriteRegStr HKCU "${KEY}" "DisplayName" "${PRODUCT}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  !ifndef QA
    WriteRegStr HKCU "${KEY}" "HandoffSHA256" "${HANDOFF_SHA}"
  !endif
  WriteRegStr HKCU "${KEY}" "Publisher" "Lutein Studio"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" '$\"$INSTDIR\Calix.exe$\",0'
  WriteRegStr HKCU "${KEY}" "UninstallString" '$\"$INSTDIR\uninstall.exe$\"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '$\"$INSTDIR\calix-remove-core.exe$\" /S'
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZE_KB}
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  !insertmacro RecordLink "$DeskLink" $NewDesk "Desktop"
  !insertmacro RecordLink "$StartLink" $NewStart "Start"
  !insertmacro RecordLink "$MemoriaLink" $NewMemoria "Memoria"
  IfErrors rollback
  ${If} $BaseKey == "${BETA_KEY}"
    ; Only retire shortcuts stamped by our own installer. The shared Memoria
    ; shortcut already points at the exact same executable after an upgrade.
    !ifdef QA
      !insertmacro RemoveLink "${BETA_DEST} desktop.lnk" "Desktop"
      !insertmacro RemoveLink "${BETA_DEST} start.lnk" "Start"
      !insertmacro RemoveLink "${BETA_DEST} Memoria.lnk" "Memoria"
    !else
      ${If} $NewMemoria != 1
        ReadRegStr $2 HKCU "$BaseKey" "MemoriaTimestamp"
        ${If} $2 != ""
          WriteRegStr HKCU "${KEY}" "MemoriaTimestamp" "$2"
        ${EndIf}
      ${EndIf}
      !insertmacro RemoveLink "$DESKTOP\${BETA_PRODUCT}.lnk" "Desktop"
      !insertmacro RemoveLink "$SMPROGRAMS\${BETA_PRODUCT}.lnk" "Start"
    !endif
    DeleteRegKey HKCU "${BETA_KEY}"
  ${EndIf}
  ${If} $Existing == 1
    StrCpy $R9 "$Previous"
    Call EraseOwnedFiles
  ${EndIf}
  !insertmacro Phase "complete"
  ; The Tauri shell verifies the installed binary and waits for the main window.
  SetErrorLevel 0
  Quit

rollback:
  ${If} $NewMemoria == 1
    Delete "$MemoriaLink"
  ${EndIf}
  SetOutPath "$TEMP"
  ${If} $NewDesk == 1
    Delete "$DeskLink"
  ${EndIf}
  ${If} $NewStart == 1
    Delete "$StartLink"
  ${EndIf}
  StrCpy $R9 "$INSTDIR"
  Call EraseOwnedFiles
  ${If} $Existing == 1
    Rename "$Previous" "$INSTDIR"
    ${If} $BaseKey == "${BETA_KEY}"
      DeleteRegKey HKCU "${KEY}"
      SetErrorLevel $Failure
      Quit
    ${EndIf}
    WriteRegStr HKCU "${KEY}" "DisplayVersion" "$OldVersion"
    WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $OldSize
    !ifndef QA
      ${If} $OldHandoffSHA == ""
        DeleteRegValue HKCU "${KEY}" "HandoffSHA256"
      ${Else}
        WriteRegStr HKCU "${KEY}" "HandoffSHA256" "$OldHandoffSHA"
      ${EndIf}
    !endif
  ${Else}
    DeleteRegKey HKCU "${KEY}"
  ${EndIf}
  SetErrorLevel $Failure
  Quit
abandon:
  SetOutPath "$TEMP"
  StrCpy $R9 "$Stage"
  Call EraseOwnedFiles
diskError:
  !insertmacro Fail 14
SectionEnd

Function un.onInit
  !insertmacro Init
  ${If} $BaseKey != "${KEY}"
    !insertmacro Fail 16
  ${EndIf}
  !insertmacro VerifyInstallation
  ${IfNot} ${Silent}
    SetSilent silent
    InitPluginsDir
    ClearErrors
    CopyFiles /SILENT "$INSTDIR\uninstall.exe" "$PLUGINSDIR"
    CopyFiles /SILENT "$INSTDIR\calix-remove-core.exe" "$PLUGINSDIR"
    ${IfNot} ${Errors}
      System::Call 'kernel32::SetEnvironmentVariableW(w "CALIX_UNINSTALL_DIR", w "$INSTDIR") i.r0'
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
    MessageBox MB_OK|MB_ICONEXCLAMATION "제거 창을 열 수 없습니다."
    !insertmacro Fail 16
  ${EndIf}
FunctionEnd

!macro ForgetReader Ext Kind
  ReadRegStr $R7 HKCU "Software\Classes\Calix.Interpreter.${Kind}\shell\open\command" ""
  ${If} $R7 == '$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\"'
    ReadRegStr $R8 HKCU "Software\Classes\.${Ext}" ""
    ${If} $R8 == "Calix.Interpreter.${Kind}"
      DeleteRegValue HKCU "Software\Classes\.${Ext}" ""
    ${EndIf}
    DeleteRegValue HKCU "Software\Classes\.${Ext}\OpenWithProgids" "Calix.Interpreter.${Kind}"
    DeleteRegKey HKCU "Software\Classes\Calix.Interpreter.${Kind}"
  ${EndIf}
!macroend

!macro ForgetInterpreter
  !ifndef QA
    !insertmacro ForgetReader "md" "MD"
    !insertmacro ForgetReader "markdown" "MARKDOWN"
    !insertmacro ForgetReader "txt" "TXT"
    !insertmacro ForgetReader "docx" "DOCX"
    !insertmacro ForgetReader "epub" "EPUB"
    !insertmacro ForgetReader "pdf" "PDF"
    ReadRegStr $R7 HKCU "Software\Classes\Applications\Calix-Interpreter.exe\shell\open\command" ""
    ${If} $R7 == '$\"$INSTDIR\Calix-Interpreter.exe$\" $\"%1$\"'
      DeleteRegKey HKCU "Software\Classes\Applications\Calix-Interpreter.exe"
    ${EndIf}
    ReadRegStr $R7 HKCU "Software\Lutein Studio\Calix Interpreter 2\Capabilities" "ApplicationIcon"
    ${If} $R7 == '$\"$INSTDIR\Calix-Interpreter.exe$\",0'
      DeleteRegKey HKCU "Software\Lutein Studio\Calix Interpreter 2\Capabilities"
      DeleteRegKey /ifempty HKCU "Software\Lutein Studio\Calix Interpreter 2"
      ReadRegStr $R7 HKCU "Software\RegisteredApplications" "Calix Interpreter 2.0"
      ${If} $R7 == "Software\Lutein Studio\Calix Interpreter 2\Capabilities"
        DeleteRegValue HKCU "Software\RegisteredApplications" "Calix Interpreter 2.0"
      ${EndIf}
    ${EndIf}
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
    ClearErrors
  !endif
!macroend

Section "Uninstall"
  !insertmacro CheckApps
  !insertmacro CheckBusy "uninstall.exe"
  !insertmacro CheckBusy "calix-remove-core.exe"
  !insertmacro Phase "removing"
  SetOutPath "$TEMP"
  StrCpy $R9 "$INSTDIR"
  !include "clean.nsh"
  ${If} ${FileExists} "$INSTDIR\Calix.exe"
  ${OrIf} ${FileExists} "$INSTDIR\calix-engine.exe"
  ${OrIf} ${FileExists} "$INSTDIR\Calix-Interpreter.exe"
  ${OrIf} ${FileExists} "$INSTDIR\Calix-Memoria.exe"
  ${OrIf} ${FileExists} "$INSTDIR\_internal\memoria\memoria-core.exe"
  ${OrIf} ${FileExists} "$INSTDIR\uninstall.exe"
  ${OrIf} ${FileExists} "$INSTDIR\calix-remove-core.exe"
    !insertmacro Fail 13
  ${EndIf}
  !insertmacro RemoveLink "$DeskLink" "Desktop"
  !insertmacro RemoveLink "$StartLink" "Start"
  !insertmacro RemoveLink "$MemoriaLink" "Memoria"
  !insertmacro ForgetInterpreter
  DeleteRegKey HKCU "${KEY}"
  !insertmacro Phase "complete"
  SetErrorLevel 0
SectionEnd
