# Build the 32-bit CoJ2 probe DLL, stage it under mods/coj2/, and install into the game folder.
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $Root
$Src = Join-Path $Root "src"
$OutDir = Join-Path $Root "bin"
$ModsDir = Join-Path $RepoRoot "mods\coj2"
$GameDir = "G:\Jeux\SteamLibrary\steamapps\common\Call of Juarez - Bound in Blood"

$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw "MSVC x86 tools not found" }

$vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvarsall.bat"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Item -ItemType Directory -Force -Path $ModsDir | Out-Null

$cmd = @"
call "$vcvars" x86 >nul
cd /d "$Src"
cl /nologo /O2 /LD /EHsc /W3 /D_CRT_SECURE_NO_WARNINGS /DWIN32 /D_WINDOWS /D_USRDLL ^
  dllmain.cpp hooks_coj2.cpp hook.cpp log.cpp daemon.cpp ^
  /link /DEF:dinput8.def /OUT:"$OutDir\dinput8.dll" /DLL user32.lib kernel32.lib ws2_32.lib
if errorlevel 1 exit /b 1
"@

cmd /c $cmd
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
$DllPath = Join-Path $OutDir "dinput8.dll"
if (-not (Test-Path $DllPath)) { throw "dinput8.dll was not produced" }

Copy-Item -Force $DllPath (Join-Path $ModsDir "dinput8.dll")
Write-Host "Staged: $ModsDir\dinput8.dll"

if (-not (Test-Path -LiteralPath $GameDir)) {
    Write-Warning "Game folder not found: $GameDir"
    Write-Host "Built: $DllPath — use the UI Install Probe button, or copy manually into the game root."
    exit 0
}

Copy-Item -Force $DllPath (Join-Path $GameDir "dinput8.dll")
Write-Host ""
Write-Host "Installed: $GameDir\dinput8.dll"
Write-Host "Log will appear at: $GameDir\tsc_coj2_hooks.log"
Write-Host ""
Write-Host "1) Start the vest daemon and CoJ2 integration (UI Start or coj2_start)"
Write-Host "2) Launch Call of Juarez: Bound in Blood"
Write-Host "3) Enter a level / match, shoot, take damage"
Write-Host "4) Check Live Events in the UI or tsc_coj2_hooks.log"
