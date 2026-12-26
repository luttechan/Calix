Unicode true
RequestExecutionLevel user
CRCCheck force
SetCompressor /SOLID lzma
SetCompressorDictSize 16
Name "Calix Companion"
OutFile "${OUTPUT}"
BrandingText "Lutein Studio"
InstallDir "$LOCALAPPDATA\Programs\Calix Companion"
VIProductVersion "1.0.1.0"
VIAddVersionKey "ProductName" "Calix Companion"
VIAddVersionKey "FileDescription" "Calix Companion Setup"
VIAddVersionKey "FileVersion" "1.0.1"
VIAddVersionKey "LegalCopyright" "© Lutein Studio"
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!define MUI_ICON "${MARK}"
!define MUI_UNICON "${MARK}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Calix Companion"
!define MUI_WELCOMEPAGE_TEXT "클로네와 가나, 별빛 과수원의 이야기.$\r$\n$\r$\nCalix Aurora 1.10.6을 먼저 설치하세요. 기존 어시스턴트 설정은 유지됩니다.$\r$\n$\r$\n$INSTDIR"
!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_FINISHPAGE_TITLE "Calix Companion"
!define MUI_FINISHPAGE_TEXT "Calix 설정에서 어시스턴트를 선택할 수 있습니다."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Calix Companion.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Companion 열기"
!define MUI_FINISHPAGE_RUN_NOTCHECKED
!define MUI_COMPONENTSPAGE_NODESC
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Calix Companion"
!define PROTOCOL "Software\Classes\calix-companion"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
!include "${LIST}"

!macro session
  SetShellVarContext current
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\CalixCompanion.Install.1") p.r8 ?e'
  Pop $9
  ${If} $9 != 0
    SetErrorLevel 3
    Abort
  ${EndIf}
!macroend

Function .onInit
  !insertmacro session
!ifdef ISOLATED
  StrCpy $INSTDIR "${ISOLATED}"
!else
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Calix Companion"
!endif
FunctionEnd

Function un.onInit
  !insertmacro session
!ifdef ISOLATED
  StrCpy $INSTDIR "${ISOLATED}"
!else
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Calix Companion"
!endif
FunctionEnd

Section
  SetOutPath "$INSTDIR"
  ClearErrors
  FileOpen $0 "$INSTDIR\updating" w
  FileClose $0
  IfErrors failed
  ClearErrors
  File "/oname=Calix Companion.exe" "${LAUNCHER}"
  !insertmacro put_assets
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors failed
  ; A repair preserves a valid installation, but replaces a truncated receipt.
  IfFileExists "$INSTDIR\install.id" 0 issue
  ClearErrors
  FileOpen $0 "$INSTDIR\install.id" r
  IfErrors failed
  FileSeek $0 0 END $3
  FileSeek $0 0 SET
  FileRead $0 $2 40
  FileClose $0
  StrCmp $3 38 0 issue
  StrLen $3 $2
  StrCmp $3 38 0 issue
  StrCpy $3 $2 1
  StrCmp $3 "{" 0 issue
  System::Call 'ole32::CLSIDFromString(w r2, g .r4) i.r3'
  StrCmp $3 0 valid
issue:
  ClearErrors
  System::Call 'ole32::CoCreateGuid(g .r2) i.r3'
  StrCmp $3 0 0 failed
  StrLen $3 $2
  StrCmp $3 38 0 failed
  FileOpen $0 "$INSTDIR\install.id" w
  FileWrite $0 "$2"
  FileClose $0
  IfErrors failed
valid:
!ifndef ISOLATED
  ClearErrors
  CreateShortCut "$SMPROGRAMS\Calix Companion.lnk" "$INSTDIR\Calix Companion.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Calix Companion"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "1.0.1"
  WriteRegStr HKCU "${KEY}" "Publisher" "Lutein Studio"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" '"$INSTDIR\Calix Companion.exe"'
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZE}
  WriteRegStr HKCU "${PROTOCOL}" "" "URL:Calix Companion"
  WriteRegStr HKCU "${PROTOCOL}" "URL Protocol" ""
  WriteRegStr HKCU "${PROTOCOL}\DefaultIcon" "" '"$INSTDIR\Calix Companion.exe",0'
  WriteRegStr HKCU "${PROTOCOL}\shell\open\command" "" '"$INSTDIR\Calix Companion.exe" "%1"'
  IfErrors failed
!endif
  Delete "$INSTDIR\removed"
  ClearErrors
  Delete "$INSTDIR\updating"
  IfErrors failed
  Goto done
failed:
  SetErrorLevel 2
  Abort "설치 폴더를 확인한 후 다시 시도하세요."
done:
SectionEnd

Section "Uninstall"
  SetOutPath "$TEMP"
  FileOpen $0 "$INSTDIR\updating" w
  FileClose $0
  !insertmacro drop_assets
  Delete "$INSTDIR\Calix Companion.exe"
  Delete "$INSTDIR\install.id"
  IfFileExists "$INSTDIR\install.id" failed 0
  Delete "$INSTDIR\Uninstall.exe"
!ifndef ISOLATED
  Delete "$SMPROGRAMS\Calix Companion.lnk"
  DeleteRegKey HKCU "${KEY}"
  ReadRegStr $3 HKCU "${PROTOCOL}\shell\open\command" ""
  StrCmp $3 '"$INSTDIR\Calix Companion.exe" "%1"' 0 +2
    DeleteRegKey HKCU "${PROTOCOL}"
!endif
  Delete "$INSTDIR\updating"
  ClearErrors
  RMDir "$INSTDIR"
  IfErrors 0 done
  FileOpen $0 "$INSTDIR\removed" w
  FileClose $0
  Goto done
failed:
  SetErrorLevel 2
  Abort "파일을 닫은 후 다시 시도하세요."
done:
SectionEnd
