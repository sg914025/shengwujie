@echo off
cd /d "%~dp0"
if exist "..\.venv\Scripts\python.exe" (
  "..\.venv\Scripts\python.exe" service.py
) else (
  python service.py
)
if errorlevel 1 pause
