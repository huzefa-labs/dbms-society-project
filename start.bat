@echo off
title Housing Society CMS - Starting...
cd /d "%~dp0"

echo ========================================
echo   Starting Housing Society CMS
echo ========================================
echo.

echo Starting backend (FastAPI) on port 8000...
start "CMS Backend" cmd /k "cd /d "%~dp0backend" && call .venv\Scripts\activate.bat && uvicorn app.main:app --reload --port 8000"

echo Starting frontend (Vite) on port 5173...
start "CMS Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Waiting for servers to boot...
timeout /t 6 /nobreak >nul

echo Opening browser...
start http://localhost:5173

echo.
echo Both servers are running in their own windows.
echo You can close THIS window - the backend/frontend windows will keep running.
echo To stop the app, just close the "CMS Backend" and "CMS Frontend" windows.
echo.
timeout /t 8
