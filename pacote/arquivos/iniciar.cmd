@echo off
chcp 65001 >nul
title Estoque de componentes
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Node.js não está instalado. Baixe a versão LTS em https://nodejs.org
  echo e depois abra este arquivo de novo.
  echo.
  pause
  exit /b 1
)
if /i "%~1"=="sem-navegador" (node iniciar.mjs) else (node iniciar.mjs --abrir)
if errorlevel 1 pause
