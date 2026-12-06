!macro behvioKillAll
  ; Stop NetShield (GoodbyeDPI) Windows service + WinDivert driver so their files are NOT locked
  nsExec::ExecToStack 'sc.exe stop GoodbyeDPI'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'sc.exe stop WinDivert1.4'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'sc.exe stop WinDivert'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM Behvio.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM Magpie.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM PresentMon.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM behvio-netshield.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM goodbyedpi.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM tun2socks.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM warp-plus.exe /T'
  Pop $0
  Pop $1
  Sleep 1200
!macroend

!macro customInit
  !insertmacro behvioKillAll
!macroend

!macro customCheckAppRunning
  !insertmacro behvioKillAll
!macroend

!macro customUnInit
  !insertmacro behvioKillAll
!macroend
