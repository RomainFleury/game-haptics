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

# Remove stale outputs so a failed cl cannot leave an old DLL looking "fresh".
Remove-Item -Force (Join-Path $OutDir "dinput8.dll") -ErrorAction SilentlyContinue
Remove-Item -Force (Join-Path $Src "*.obj"), (Join-Path $Src "*.exp"), (Join-Path $Src "*.lib") -ErrorAction SilentlyContinue

$DllPath = Join-Path $OutDir "dinput8.dll"
$cmd = @"
call "$vcvars" x86 >nul
cd /d "$Src"
cl /nologo /O2 /LD /EHsc /W3 /D_CRT_SECURE_NO_WARNINGS /DWIN32 /D_WINDOWS /D_USRDLL ^
  dllmain.cpp hooks_coj2.cpp hook.cpp log.cpp daemon.cpp ^
  /link /DEF:dinput8.def /OUT:"$DllPath" /DLL user32.lib kernel32.lib ws2_32.lib
if errorlevel 1 exit /b 1
"@

cmd /c $cmd
if ($LASTEXITCODE -ne 0) { throw "Build failed (cl exit $LASTEXITCODE)" }
# cl may leave the DLL next to sources if /OUT quoting fails — accept either and normalize.
$srcDll = Join-Path $Src "dinput8.dll"
if (-not (Test-Path $DllPath) -and (Test-Path $srcDll)) {
    Move-Item -Force $srcDll $DllPath
}
if (-not (Test-Path $DllPath)) { throw "dinput8.dll was not produced" }

# Sanity: TCP probe must contain the daemon command string.
$probe = [System.Text.Encoding]::ASCII.GetString([System.IO.File]::ReadAllBytes($DllPath))
if ($probe -notlike "*coj2_event*") {
    throw "Built dinput8.dll is missing coj2_event — refused to stage a stale/wrong binary."
}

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
