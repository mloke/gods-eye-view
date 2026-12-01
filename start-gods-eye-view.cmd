@echo off
setlocal EnableExtensions
rem Start God's Eye View from a login or custom PC startup script:
rem   call D:\Github_Personal\gods-eye-view\start-gods-eye-view.cmd
cd /d "%~dp0"

set "NODE_EXE="
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LocalAppData%\Programs\node\node.exe" set "NODE_EXE=%LocalAppData%\Programs\node\node.exe"
if not defined NODE_EXE (
  for /f "delims=" %%N in ('where node 2^>nul') do (
    set "NODE_EXE=%%N"
    goto have_node
  )
)
:have_node
if not defined NODE_EXE (
  echo [GodsEyeView] Node.js was not found. Install Node.js 24.14 or 26, then run this again.
  exit /b 1
)

"%NODE_EXE%" "%~dp0scripts\startup.mjs" %*
exit /b %ERRORLEVEL%
