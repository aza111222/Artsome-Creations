@echo off
cd /d "%~dp0\.."
echo Syncing %CD% to GitHub...
git status -s
for /f "delims=" %%i in ('git status --porcelain') do set HAS_CHANGES=1
if defined HAS_CHANGES (
  git add -A
  git commit -m "wip: quick sync"
)
git push
if errorlevel 1 (
  echo.
  echo Push failed. Check your connection or pull first.
) else (
  echo.
  echo Done! Everything is pushed to GitHub.
)
pause
