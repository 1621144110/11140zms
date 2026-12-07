@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PYTHONUTF8=1"

if not exist "build.py" (
    echo [错误] 当前目录下未找到 build.py，请确认本文件位于项目根目录。
    echo.
    pause
    exit /b 1
)

set "PY_CMD="
where py >nul 2>&1
if not errorlevel 1 (
    py -3 --version >nul 2>&1
    if not errorlevel 1 set "PY_CMD=py -3"
)
if not defined PY_CMD (
    where python >nul 2>&1
    if not errorlevel 1 set "PY_CMD=python"
)
if not defined PY_CMD (
    where python3 >nul 2>&1
    if not errorlevel 1 set "PY_CMD=python3"
)

if not defined PY_CMD (
    echo [错误] 未检测到 Python，请先安装 Python 并勾选 "Add Python to PATH"。
    echo.
    pause
    exit /b 1
)

echo 正在执行: %PY_CMD% build.py %*
echo.
%PY_CMD% "build.py" %*
set "EXIT_CODE=%errorlevel%"

echo.
if %EXIT_CODE% equ 0 (
    echo [完成] 构建成功。
) else (
    echo [失败] 构建出错，退出码: %EXIT_CODE%
)
echo.
pause
exit /b %EXIT_CODE%
