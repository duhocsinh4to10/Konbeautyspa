@echo off
chcp 65001 >nul
title Kon Beauty Skincare
cd /d "%~dp0"
if exist "backend\data\da-len-mang.txt" goto mang
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]>22||(v[0]===22&&v[1]>=13)?0:1)" >nul 2>nul
if errorlevel 1 (
  echo.
  echo  May nay chua co Node.js ban 22.13 tro len.
  echo  Tai ban LTS tai https://nodejs.org, cai dat, roi mo lai file nay.
  echo.
  pause
  exit /b 1
)
set HOST=0.0.0.0
echo  Neu Windows hoi quyen truy cap mang, chi chon mang rieng (Private).
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:3210"
node --disable-warning=ExperimentalWarning backend\src\server.js
pause
exit /b
:mang
set "DIACHI="
set /p DIACHI=<"backend\data\da-len-mang.txt"
echo.
echo  Web da chuyen len mang, dang mo %DIACHI%
start "" "%DIACHI%"
timeout /t 5 >nul
