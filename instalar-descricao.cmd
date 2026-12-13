@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist .venv-ocr\Scripts\python.exe (
  echo Execute instalar-leitores.cmd primeiro para preparar o ambiente Python.
  pause
  exit /b 1
)
echo Baixando o modelo visual gratuito. Esta etapa usa internet apenas para instalar.
.venv-ocr\Scripts\python.exe -m pip install --no-deps -r backend\requirements-vision.txt
if errorlevel 1 exit /b 1
.venv-ocr\Scripts\python.exe -m backend.prepare_vision
if errorlevel 1 (
  echo Falha na preparacao. Confira a mensagem acima.
  pause
  exit /b 1
)
echo Descricao visual preparada e testada offline. Reinicie o Go Beyond.
pause
