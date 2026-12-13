; DOCIUM Desktop Windows Installer (Inno Setup 6 Script)
; Builds a standard desktop installer with selectable destination path,
; Start Menu & optional Desktop shortcuts, clean upgrade termination, and
; user-data preservation across uninstall/upgrades.

#define MyAppName "Docium"
#ifndef MyAppVersion
  #define MyAppVersion "0.1.0"
#endif
#define MyAppPublisher "Docium Open Source"
#define MyAppURL "https://github.com/smsram/docium"
#define MyAppExeName "DociumLauncher.exe"

[Setup]
AppId={{8F2E49A1-6C5B-4B9E-A3D1-9D7E3F8A2104}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=no
DisableDirPage=no
AllowNoIcons=yes
LicenseFile=..\LICENSE
OutputDir=..\release
OutputBaseFilename=Docium-Setup-Windows-x64
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UsePreviousAppDir=yes
UsePreviousGroup=yes
UsePreviousTasks=yes
CloseApplications=yes
RestartApplications=no
SetupIconFile=docium.ico
UninstallDisplayIcon={app}\docium.ico

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\dist\desktop\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\docium.ico"; WorkingDir: "{app}"; Comment: "Launch Docium Workspace in Browser"
Name: "{group}\Stop {#MyAppName} Server"; Filename: "{app}\{#MyAppExeName}"; Parameters: "--stop"; IconFilename: "{app}\docium.ico"; WorkingDir: "{app}"; Comment: "Stop Docium local background server"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\docium.ico"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\{#MyAppExeName}"; Parameters: "--stop"; Flags: runhidden; RunOnceId: "StopDociumOnUninstall"

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  LauncherPath: String;
  TempLauncherPath: String;
begin
  if CurStep = ssInstall then
  begin
    { Preserve all user workspaces, settings, and encrypted secrets under %LOCALAPPDATA%\Docium\data }
    { Gracefully stop any running Docium server cleanly before updating binary/app files }
    LauncherPath := ExpandConstant('{app}\{#MyAppExeName}');
    if FileExists(LauncherPath) then
    begin
      Exec(LauncherPath, '--stop', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    end
    else
    begin
      ExtractTemporaryFile('{#MyAppExeName}');
      TempLauncherPath := ExpandConstant('{tmp}\{#MyAppExeName}');
      if FileExists(TempLauncherPath) then
      begin
        Exec(TempLauncherPath, '--stop', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
      end;
    end;
    Sleep(400);
  end;
  if CurStep = ssPostInstall then
  begin
    { Mark Inno installation so live auto-updater selects the Inno silent installer path }
    SaveStringToFile(ExpandConstant('{app}\.docium-installer-type'), 'windows-inno', False);
  end;
end;

