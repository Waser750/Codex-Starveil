@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -I -B -X utf8 start.py %*
) else (
    py.exe -3 -I -B -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
    if errorlevel 1 (
        python.exe -I -B -X utf8 start.py %*
    ) else (
        py.exe -3 -I -B -X utf8 start.py %*
    )
)
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" if "%~1"=="" pause
exit /b %RESULT%
