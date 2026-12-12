@echo off
cd /d "%~dp0.."
node tools/8019-cli-bench.mjs elite --runs 100
echo.
echo ==== done. Select the table above and copy. Press any key to close ====
pause >nul
