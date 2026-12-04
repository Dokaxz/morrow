; Hooks do instalador NSIS (o electron-builder inclui build/installer.nsh sozinho).
;
; customCheckAppRunning substitui a verificação padrão de "app aberto". A padrão
; conta os processos com (Get-CimInstance ...).Count, e no PowerShell 5.1 esse
; .Count vem vazio quando há um processo só. Era o caso do servidor MCP que o
; Claude abre (Morrow.exe com ELECTRON_RUN_AS_NODE, sem janela): o instalador
; achava que nada estava aberto, não fechava o processo e a desinstalação da
; versão antiga falhava com "Falha ao desinstalar ... : 2".
;
; Aqui fechamos tudo o que roda de dentro da pasta de instalação (o app e
; qualquer servidor MCP) e conferimos com o tasklist antes de seguir.

!macro morrowIsRunning _RETURN
  ; 0 = tem Morrow.exe deste usuário aberto
  nsExec::Exec `"$CmdPath" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\""`
  Pop ${_RETURN}
!macroend

!macro morrowKillAll
  ; Pelo caminho: tudo o que roda de dentro da pasta de instalação.
  nsExec::Exec `"$PowerShellPath" -NoProfile -NonInteractive -ExecutionPolicy Bypass -C "@(Get-CimInstance -ClassName Win32_Process | ? {$$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('$INSTDIR\', 'OrdinalIgnoreCase')}) | % { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  ; Pelo nome, caso o PowerShell não esteja disponível ou bloqueado.
  nsExec::Exec `"$CmdPath" /C taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq %USERNAME%"`
  Pop $0
!macroend

!macro customCheckAppRunning
  !insertmacro morrowIsRunning $R0
  ${if} $R0 == 0
    ${ifNot} ${isUpdated}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK morrowDoClose
      Quit
    ${endIf}
    morrowDoClose:
    DetailPrint "$(appClosing)"
    StrCpy $R1 0
    morrowCloseLoop:
      !insertmacro morrowKillAll
      Sleep 700
      !insertmacro morrowIsRunning $R0
      ${if} $R0 != 0
        Goto morrowClosed
      ${endIf}
      IntOp $R1 $R1 + 1
      ${if} $R1 < 5
        Sleep 1000
        Goto morrowCloseLoop
      ${endIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY morrowRetry
      Quit
      morrowRetry:
      StrCpy $R1 0
      Goto morrowCloseLoop
    morrowClosed:
    ; dá um tempo para o Windows soltar os arquivos
    Sleep 500
  ${endIf}
!macroend
