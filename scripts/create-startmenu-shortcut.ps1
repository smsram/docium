$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

$CscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $CscPath)) {
  throw ".NET Framework csc.exe not found at $CscPath"
}

$IconPath = Join-Path $Root "installer\docium.ico"
$LauncherExe = Join-Path $Root "launcher\DociumLauncher.exe"
if (Test-Path $IconPath) {
  & $CscPath /nologo /optimize /target:winexe /win32icon:$IconPath /out:$LauncherExe /reference:System.Windows.Forms.dll (Join-Path $Root "launcher\DociumLauncher.cs")
} else {
  & $CscPath /nologo /optimize /target:winexe /out:$LauncherExe /reference:System.Windows.Forms.dll (Join-Path $Root "launcher\DociumLauncher.cs")
}
if ($LASTEXITCODE -ne 0) { throw "Failed compiling DociumLauncher.exe" }

$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Docium"
New-Item -ItemType Directory -Force -Path $StartMenuDir | Out-Null

$WshShell = New-Object -ComObject WScript.Shell

$LaunchShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuDir "Docium.lnk"))
$LaunchShortcut.TargetPath = $LauncherExe
$LaunchShortcut.WorkingDirectory = $Root
$LaunchShortcut.Description = "Start Docium Workspace and open in browser"
if (Test-Path $IconPath) { $LaunchShortcut.IconLocation = "$IconPath,0" }
$LaunchShortcut.Save()

$StopShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuDir "Stop Docium Server.lnk"))
$StopShortcut.TargetPath = $LauncherExe
$StopShortcut.Arguments = "--stop"
$StopShortcut.WorkingDirectory = $Root
$StopShortcut.Description = "Gracefully stop Docium local background server"
if (Test-Path $IconPath) { $StopShortcut.IconLocation = "$IconPath,0" }
$StopShortcut.Save()

Write-Host "Created Start Menu shortcuts in $StartMenuDir" -ForegroundColor Green

