@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop';" ^
  "function ObtenerEscuchaRecetario { Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -eq 8010 -and $_.LocalAddress -eq '127.0.0.1' } }" ^
  "try {" ^
  "  $escucha=@(ObtenerEscuchaRecetario);" ^
  "  if ($escucha.Count -eq 0) { Write-Output 'No hay servidor escuchando en 127.0.0.1:8010.'; exit 0 }" ^
  "  if ($escucha.Count -ne 1) { throw 'No se pudo identificar un unico servidor.' }" ^
  "  $idServidor=[int]$escucha[0].OwningProcess;" ^
  "  $proceso=Get-Process -Id $idServidor;" ^
  "  $info=Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId='+$idServidor);" ^
  "  $raiz=(Get-Location).Path;" ^
  "  $interprete=Join-Path $raiz '.venv\Scripts\pythonw.exe';" ^
  "  $scriptRx=Join-Path $raiz 'run_server.py';" ^
  "  $orden=([string]$info.CommandLine).Replace([string][char]34,'').Trim();" ^
  "  $permitidas=@(($interprete+' '+$scriptRx),($interprete+' '+$scriptRx+' --reinicio'),($interprete+' run_server.py --reinicio'));" ^
  "  if ($proceso.ProcessName -ne 'pythonw' -or $orden -notin $permitidas) { throw 'Otro proceso usa el puerto 8010. No se detuvo.' }" ^
  "  if (-not $proceso.HasExited) { Stop-Process -InputObject $proceso -ErrorAction Stop }" ^
  "  if (-not $proceso.WaitForExit(8000) -or @(ObtenerEscuchaRecetario).Count -gt 0) { throw 'El puerto 8010 sigue ocupado.' }" ^
  "  $dir=if($env:RECETARIO_DATA_DIR){$env:RECETARIO_DATA_DIR}else{Join-Path $raiz 'data'};" ^
  "  $archivo=Join-Path $dir 'server.pid';" ^
  "  if ((Test-Path -LiteralPath $archivo -PathType Leaf) -and (Get-Content -LiteralPath $archivo -Raw).Trim() -eq [string]$idServidor) { Remove-Item -LiteralPath $archivo }" ^
  "  Write-Output ('Servidor detenido. Puerto 8010 libre. PID '+$idServidor);" ^
  "} catch { Write-Output $_.Exception.Message; exit 1 }"
if errorlevel 1 (
  pause
  exit /b 1
)
endlocal
