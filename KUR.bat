@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js kurulu degil. https://nodejs.org adresinden LTS surumunu kurup tekrar dene.
  pause
  exit /b 1
)
node --experimental-strip-types --disable-warning=ExperimentalWarning src/kur.ts
if errorlevel 1 goto son
node --experimental-strip-types --disable-warning=ExperimentalWarning src/zamanla.ts
:son
pause
