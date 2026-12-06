!macro customInit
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
  nsExec::ExecToStack 'taskkill /F /IM tun2socks.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM warp-plus.exe /T'
  Pop $0
  Pop $1
  Sleep 700
!macroend

!macro customCheckAppRunning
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
  nsExec::ExecToStack 'taskkill /F /IM tun2socks.exe /T'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM warp-plus.exe /T'
  Pop $0
  Pop $1
  Sleep 500
!macroend
