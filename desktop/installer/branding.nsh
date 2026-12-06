!define CALIX_SETUP_FONT_FACE "Pretendard Variable"
!define CALIX_SETUP_FONT "${__FILEDIR__}\..\..\asset\style\PretendardVariable.ttf"
!define CALIX_SETUP_FONT_LICENSE "${__FILEDIR__}\..\..\asset\style\Pretendard-OFL.txt"

; The Tauri window polls a private status file while NSIS installs in the background.
!macro CalixSetupPhase phase
  Push $0
  Push $1
  ClearErrors
  ReadEnvStr $0 "CALIX_SETUP_STATUS"
  IfErrors +6
  FileOpen $1 "$0" a
  IfErrors +4
  FileSeek $1 0 END
  FileWrite $1 "${phase}$\r$\n"
  FileClose $1
  Pop $1
  Pop $0
  ClearErrors
!macroend
