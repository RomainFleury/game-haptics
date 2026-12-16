@echo off
setlocal EnableDelayedExpansion

:: TSCHaptics - Release Builder for Windows
:: This script builds a complete Windows installer
::
:: Prerequisites:
::   - Python 3.14+ (in PATH)
::   - Node.js 18+ (in PATH)
::   - Yarn 4.11.0 (run check-setup.bat)
::
:: Output:
::   web/release/<yyyy-MM-dd_HH-mm_xxxxxxxx>/TSCHaptics Setup 1.0.0.exe

echo.
echo ========================================
echo   TSCHaptics - Release Builder
echo ========================================
echo.

:: Load optional local python override (windows\.env.bat)
if exist "%~dp0.env.bat" call "%~dp0.env.bat"

:: Resolve Python command (TSV_PYTHON -> py -3.14 -> python/python3)
set "PYTHON_CMD="
if defined TSV_PYTHON (
    set "PYTHON_CMD=%TSV_PYTHON%"
) else (
    echo "TSV PYTHON NOT DEFINED CHECK .env.bat"
    exit /b 1
)

echo [1/5] Checking setup
call "%~dp0check-setup.bat"
call "%~dp0setup\check-pyinstaller.bat"
call "%~dp0setup\check-libusb.bat"

echo [OK] Python dependencies installed

:: Step 1.5: Ensure vest-daemon-entry.py exists
echo [1.5/5] Ensuring vest-daemon-entry.py exists...
call "%~dp0setup\ensure-vest-daemon-entry.bat"
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to ensure vest-daemon-entry.py exists!
    exit /b 1
)
echo.

:: Step 2: Build Python daemon
echo [2/5] Building Python daemon vest-daemon.exe...
cd /d "%~dp0..\modern-third-space\build"
set SRC_DIR=%CD%\..\src


:: Include libusb DLL in the bundle (extracted to same dir as exe at runtime)
%PYTHON_CMD% -m PyInstaller --onefile --name vest-daemon --console --clean --paths "%SRC_DIR%" --add-binary "%LIBUSB_DLL%;." --hidden-import modern_third_space.vest --hidden-import modern_third_space.vest.controller --hidden-import modern_third_space.vest.status --hidden-import modern_third_space.vest.discovery --hidden-import modern_third_space.presets --hidden-import modern_third_space.server --hidden-import modern_third_space.server.daemon --hidden-import modern_third_space.server.protocol --hidden-import modern_third_space.server.client_manager --hidden-import modern_third_space.server.lifecycle --hidden-import modern_third_space.server.cs2_manager --hidden-import modern_third_space.server.alyx_manager --hidden-import modern_third_space.server.l4d2_manager --hidden-import modern_third_space.server.mafia3_manager --hidden-import modern_third_space.server.coj2_manager --hidden-import modern_third_space.server.pistolwhip_manager --hidden-import modern_third_space.server.battlesister_manager --hidden-import modern_third_space.server.gunmancontracts_manager --hidden-import modern_third_space.server.titanfall2_manager --hidden-import modern_third_space.server.cyberpunk_manager --hidden-import modern_third_space.server.starcitizen_manager --hidden-import modern_third_space.server.screen_health_manager --hidden-import modern_third_space.integrations.starcitizen --hidden-import modern_third_space.integrations.starcitizen.client --hidden-import modern_third_space.integrations.starcitizen.telemetry_pb2 --hidden-import modern_third_space.integrations.starcitizen.telemetry_pb2_grpc --hidden-import grpc --hidden-import google.protobuf --hidden-import google.protobuf.json_format --collect-all grpc --collect-all google.protobuf --hidden-import modern_third_space.relay --hidden-import modern_third_space.relay.controller --hidden-import modern_third_space.relay.mouse_recoil --hidden-import modern_third_space.recoil_link --hidden-import modern_third_space.recoil_link.link --hidden-import modern_third_space.recoil_link.protocol --hidden-import modern_third_space.legacy_adapter --hidden-import bettercam vest-daemon-entry.py
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to build daemon!
    exit /b 1
)
cd ..\..
echo.

:: Step 2b: Build ALL bundled game mods into mods\ (required for Electron package)
echo [2b/5] Building release mods (Titanfall 2 + MelonLoader mods + L4D2 check)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\scripts\prepare-release-mods.ps1"
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Release mods prepare failed.
    echo   Titanfall 2 needs VS 2022 C++ Build Tools.
    echo   Melon mods need each game installed with MelonLoader 0.6+ ^(net6^).
    exit /b 1
)
echo [OK] All bundled mods ready for packaging
echo.

:: Step 3: Install Node dependencies
echo [3/5] Installing Node.js dependencies...
call "%~dp0setup\require-corepack-yarn.bat"
if errorlevel 1 (
    echo [ERROR] Yarn 4.11.0 is required. Run check-setup.bat first.
    exit /b 1
)
cd web
call yarn install >nul 2>&1
echo [OK] Node.js dependencies installed
echo.

:: Step 4: Build React app
echo [4/5] Building React application...
call yarn build
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to build React app!
    exit /b 1
)
echo.

:: Step 4.5: Copy daemon to dist/daemon for bundling
echo [4.5/5] Preparing daemon for bundling...
if not exist "dist\daemon" mkdir dist\daemon
if exist "..\modern-third-space\build\dist\vest-daemon.exe" (
    copy /Y "..\modern-third-space\build\dist\vest-daemon.exe" "dist\daemon\" >nul
    echo [OK] Daemon copied to dist/daemon/
) else (
    echo [ERROR] Daemon executable not found!
    echo Please run: cd modern-third-space\build && python build-daemon.py
    exit /b 1
)
echo.

:: Step 5: Package with electron-builder (fresh subfolder under release\ each run)
echo [5/5] Packaging with Electron Builder...
for /f "delims=" %%i in ('node scripts\release-output-dir.mjs') do set "RELEASE_OUT=%%i"
echo Build output directory: !RELEASE_OUT!
set CSC_IDENTITY_AUTO_DISCOVERY=false
call yarn electron-builder --win --config electron-builder.yml --config.directories.output=!RELEASE_OUT!
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to package application!
    exit /b 1
)

echo.
echo ========================================
echo   BUILD SUCCESSFUL!
echo ========================================
echo.
echo Output files are in: web\!RELEASE_OUT!\
echo.
echo   - TSCHaptics Setup 1.0.0.exe -- installer
echo   - TSCHaptics-1.0.0-portable.zip -- portable
echo.
echo Open that folder in Explorer if you need it ^(each build uses a new subfolder under release\^).
echo.

pause
