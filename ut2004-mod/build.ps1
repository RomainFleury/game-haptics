# Compile TSCHaptics_UT2004 with the game's ucc.exe and stage source + README
# (and the .u when compile succeeds) under mods/ut2004/.
#
# Usage:
#   .\ut2004-mod\build.ps1
#   .\ut2004-mod\build.ps1 -GameDir "D:\Steam\steamapps\common\UT2004"

param(
    [string]$GameDir = ""
)

$ErrorActionPreference = "Stop"
$ModRoot = $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $ModRoot "..")).Path
$PackageName = "TSCHaptics_UT2004"
$SourcePackage = Join-Path $ModRoot $PackageName
$StageDir = Join-Path $RepoRoot "mods\ut2004"

function Find-GameDir {
    param([string]$Hint)
    if ($Hint -and (Test-Path (Join-Path $Hint "System"))) {
        return $Hint
    }
    $candidates = @(
        "${env:ProgramFiles(x86)}\Steam\steamapps\common\UT2004",
        "$env:ProgramFiles\Steam\steamapps\common\UT2004"
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path (Join-Path $c "System"))) {
            return $c
        }
    }
    return $null
}

New-Item -ItemType Directory -Force -Path (Join-Path $StageDir "Classes") | Out-Null
Copy-Item -Force (Join-Path $ModRoot "README.md") (Join-Path $StageDir "README.md")
Copy-Item -Force (Join-Path $SourcePackage "Classes\*.uc") (Join-Path $StageDir "Classes")

$resolved = Find-GameDir $GameDir
if (-not $resolved) {
    Write-Host "UT2004 not found. Staged UnrealScript source + README under mods/ut2004/."
    Write-Host "Install Mod will compile with the selected game's System/ucc.exe."
    exit 0
}

$ucc = Join-Path $resolved "System\ucc.exe"
if (-not (Test-Path $ucc)) {
    Write-Host "ucc.exe missing in $resolved\System. Staged source only."
    exit 0
}

$destPackage = Join-Path $resolved $PackageName
New-Item -ItemType Directory -Force -Path (Join-Path $destPackage "Classes") | Out-Null
Copy-Item -Force (Join-Path $SourcePackage "Classes\*.uc") (Join-Path $destPackage "Classes")

$ini = Join-Path $resolved "System\UT2004.ini"
if (-not (Test-Path $ini)) {
    $ini = Join-Path $resolved "System\ut2004.ini"
}
if (Test-Path $ini) {
    $text = Get-Content -Raw $ini
    if ($text -notmatch "EditPackages=$PackageName") {
        $text = $text -replace "(\[Editor\.EditorEngine\][^\[]*)", "`$1EditPackages=$PackageName`r`n"
        Set-Content -Path $ini -Value $text -NoNewline
    }
}

Push-Location (Join-Path $resolved "System")
try {
    & .\ucc.exe make
    if ($LASTEXITCODE -ne 0) {
        throw "ucc make failed with exit $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

$compiled = Join-Path $resolved "System\$PackageName.u"
if (-not (Test-Path $compiled)) {
    throw "Compile finished but $compiled is missing"
}
Copy-Item -Force $compiled (Join-Path $StageDir "$PackageName.u")
Write-Host "Staged $PackageName.u under mods/ut2004/"
