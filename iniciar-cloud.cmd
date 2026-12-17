@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv-ocr\Scripts\python.exe" (
  echo Execute instalar-leitores.cmd primeiro.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci
  if errorlevel 1 goto fail
)
call npm.cmd run build:cloud
if errorlevel 1 goto fail
echo Go Beyond Cloud - previa local em http://127.0.0.1:5184
echo Use Ctrl+C para encerrar. Nenhum servico da AWS sera acionado.
".venv-ocr\Scripts\python.exe" -m cloud.serve
if errorlevel 1 goto fail
exit /b 0
:fail
echo Nao foi possivel iniciar a previa. Veja o erro acima.
pause
exit /b 1
