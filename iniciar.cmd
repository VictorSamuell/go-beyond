@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Instale o Node.js 24 LTS e abra este arquivo novamente.
  pause
  exit /b 1
)
if not exist node_modules\vite\bin\vite.js (
  call npm.cmd ci
  if errorlevel 1 goto fail
)
if not exist dist\index.html (
  call npm.cmd run build
  if errorlevel 1 goto fail
)
call npm.cmd start
if errorlevel 1 goto fail
exit /b 0
:fail
echo Nao foi possivel iniciar. Confira a mensagem acima.
pause
exit /b 1
