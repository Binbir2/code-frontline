@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [!] 没有检测到 Node.js
  echo  请先安装：https://nodejs.org  选 LTS 版，装完再双击本文件。
  echo.
  pause
  exit /b 1
)
node server.js
echo.
echo  服务器已停止。按任意键关闭窗口。
pause >nul
