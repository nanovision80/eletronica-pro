@echo off
chcp 65001 >nul
set "ESTOQUE_PASTA=%~dp0"
set "ESTOQUE_ATALHO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Estoque de componentes.lnk"
if exist "%ESTOQUE_ATALHO%" (
  del "%ESTOQUE_ATALHO%"
  echo O programa não abre mais junto com o Windows.
  pause
  exit /b 0
)
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:ESTOQUE_ATALHO); $s.TargetPath = Join-Path $env:ESTOQUE_PASTA 'iniciar.cmd'; $s.Arguments = 'sem-navegador'; $s.WorkingDirectory = $env:ESTOQUE_PASTA; $s.WindowStyle = 7; $s.Save()"
if errorlevel 1 (echo Não foi possível criar o atalho de inicialização.) else (echo Pronto. O programa vai abrir minimizado quando você entrar no Windows. Execute este arquivo de novo para desfazer.)
pause
