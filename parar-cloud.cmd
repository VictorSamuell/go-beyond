@echo off
setlocal
cd /d "%~dp0"
".venv-ocr\Scripts\python.exe" -m cloud.serve --stop
