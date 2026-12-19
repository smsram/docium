param(
  [switch]$SkipBuild,
  [switch]$BundleNode = $true
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "==> Building Docium Desktop Package" -ForegroundColor Cyan

if (-not $SkipBuild) {
  Write-Host "1. Running Next.js standalone production build..."
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
}

$OutDir = Join-Path $Root "dist\desktop"
if (Test-Path $OutDir) { Remove-Item -Recurse -Force $OutDir }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# 2. Copy standalone output + static assets + public media
Write-Host "2. Assembling standalone server bundle..."
Copy-Item -Path (Join-Path $Root ".next\standalone\*") -Destination $OutDir -Recurse -Force
$DotNextStatic = Join-Path $Root ".next\static"
$DestStatic = Join-Path $OutDir ".next\static"
New-Item -ItemType Directory -Force -Path $DestStatic | Out-Null
Copy-Item -Path "$DotNextStatic\*" -Destination $DestStatic -Recurse -Force

$DestPublic = Join-Path $OutDir "public"
New-Item -ItemType Directory -Force -Path $DestPublic | Out-Null
Copy-Item -Path (Join-Path $Root "public\*") -Destination $DestPublic -Recurse -Force

# Copy launcher wrapper + icon + license
$DestLauncher = Join-Path $OutDir "launcher"
New-Item -ItemType Directory -Force -Path $DestLauncher | Out-Null
Copy-Item -Path (Join-Path $Root "launcher\server-wrapper.mjs") -Destination $DestLauncher -Force
Copy-Item -Path (Join-Path $Root "LICENSE") -Destination $OutDir -Force
[System.IO.File]::WriteAllText((Join-Path $OutDir ".docium-installer-type"), "windows-portable", [System.Text.UTF8Encoding]::new($false))

$IconPath = Join-Path $Root "installer\docium.ico"
if (Test-Path $IconPath) {
  Copy-Item -Path $IconPath -Destination (Join-Path $OutDir "docium.ico") -Force
}

# Remove any extraneous VCS/storage folders if traced into standalone output
foreach ($ExtraDir in @(".git", ".docium_storage", "dist", "release")) {
  $ExtraPath = Join-Path $OutDir $ExtraDir
  if (Test-Path $ExtraPath) { Remove-Item -Recurse -Force $ExtraPath }
}

# 3. Bundle portable node.exe and Skia ICU data (icudtl.dat) if present
$CanvasIcu = Get-ChildItem -Path (Join-Path $Root "node_modules\@napi-rs") -Filter "icudtl.dat" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if ($CanvasIcu) {
  $CanvasDestDir = Join-Path $OutDir "node_modules\@napi-rs\$($CanvasIcu.Directory.Name)"
  if (Test-Path $CanvasDestDir) {
    Copy-Item -Path $CanvasIcu.FullName -Destination (Join-Path $CanvasDestDir "icudtl.dat") -Force
  }
}

if ($BundleNode) {
  $RuntimeDir = Join-Path $OutDir "runtime"
  New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
  $NodeCmd = (Get-Command node -ErrorAction Stop).Source
  $NodeVerRaw = (& $NodeCmd -v).Trim()
  Write-Host "3. Bundling Node.js $NodeVerRaw runtime from $NodeCmd..."
  Copy-Item -Path $NodeCmd -Destination (Join-Path $RuntimeDir "node.exe") -Force
  if ($CanvasIcu) {
    Copy-Item -Path $CanvasIcu.FullName -Destination (Join-Path $RuntimeDir "icudtl.dat") -Force
  }
}

# Validate critical standalone runtime artifacts
foreach ($RequiredArtifact in @(
  (Join-Path $OutDir "launcher\server-wrapper.mjs"),
  (Join-Path $OutDir ".next\required-server-files.json"),
  (Join-Path $OutDir ".next\server\app\api\health\route.js"),
  (Join-Path $OutDir ".next\server\app\api\workspace\state\route.js")
)) {
  if (-not (Test-Path $RequiredArtifact)) {
    throw "Required desktop bundle file missing: $RequiredArtifact"
  }
}

# 4. Compile DociumLauncher.exe using built-in .NET csc.exe
$CscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $CscPath)) {
  throw ".NET Framework C# compiler not found at $CscPath"
}

$LauncherCs = Join-Path $Root "launcher\DociumLauncher.cs"
$LauncherExe = Join-Path $OutDir "DociumLauncher.exe"
Write-Host "4. Compiling native DociumLauncher.exe..."
if (Test-Path $IconPath) {
  & $CscPath /nologo /optimize /target:winexe /win32icon:$IconPath /out:$LauncherExe /reference:System.Windows.Forms.dll $LauncherCs
} else {
  & $CscPath /nologo /optimize /target:winexe /out:$LauncherExe /reference:System.Windows.Forms.dll $LauncherCs
}
if ($LASTEXITCODE -ne 0) { throw "DociumLauncher compilation failed" }

# 5. Compile Inno Setup Installer if ISCC is installed
$Iscc = Get-Command iscc -ErrorAction SilentlyContinue
if (-not $Iscc) {
  $StdIscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
  if (Test-Path $StdIscc) { $Iscc = Get-Item $StdIscc }
}
if ($Iscc) {
  Write-Host "5. Building Inno Setup Windows installer..."
  & $Iscc (Join-Path $Root "installer\docium.iss")
} else {
  Write-Host "5. Skipping Inno Setup (.iss) compilation (iscc.exe not installed)." -ForegroundColor Yellow
  Write-Host "   Desktop bundle ready at: $OutDir" -ForegroundColor Green
}

