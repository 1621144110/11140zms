@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "PYTHONUTF8=1"

if exist "build.py" goto :find_py
echo [ERROR] build.py not found in current directory.
echo.
pause
exit /b 1

:find_py
set "PY_CMD="

py -3 --version >nul 2>&1
if not errorlevel 1 (
    set "PY_CMD=py -3"
    goto :run_build
)

python --version >nul 2>&1
if not errorlevel 1 (
    set "PY_CMD=python"
    goto :run_build
)

python3 --version >nul 2>&1
if not errorlevel 1 (
    set "PY_CMD=python3"
    goto :run_build
)

echo [ERROR] Python 3 not found. Please install Python 3 and add it to PATH.
echo.
pause
exit /b 1

:run_build
echo Running: %PY_CMD% build.py %*
echo.
%PY_CMD% "build.py" %*
set "EXIT_CODE=%errorlevel%"
echo.
if "%EXIT_CODE%"=="0" (
    echo [OK] Build succeeded.
) else (
    echo [FAIL] Build failed with exit code: %EXIT_CODE%
)
echo.
pause
exit /b %EXIT_CODE%
