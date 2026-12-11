@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist .venv-ocr\Scripts\python.exe (
  py -3.11 -m venv .venv-ocr
  if errorlevel 1 goto fail
)
echo Instalando leitores locais. A instalacao baixa pacotes e modelos gratuitos.
.venv-ocr\Scripts\python.exe -m pip install --upgrade pip
if errorlevel 1 goto fail
.venv-ocr\Scripts\python.exe -m pip install torch==2.11.0+cu128 torchvision==0.26.0+cu128 --index-url https://download.pytorch.org/whl/cu128
if errorlevel 1 goto fail
.venv-ocr\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 goto fail
for %%E in (paddleocr paddleocr-vl) do (
  .venv-ocr\Scripts\python.exe -m backend.prepare %%E
  if errorlevel 1 goto fail
  .venv-ocr\Scripts\python.exe -m backend.prepare %%E --offline
  if errorlevel 1 goto fail
)
echo.
echo Leitores preparados e testados sem conexoes externas. Abra iniciar.cmd.
pause
exit /b 0
:fail
echo.
echo A preparacao falhou. Confira a mensagem acima.
pause
exit /b 1
