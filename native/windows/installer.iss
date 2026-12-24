; PotePup Windows x64 Inno Setup 6 Installer Script
; Produces: dist-win\PotePup-Windows-x64-Setup.exe

#ifndef AppVersion
  #define AppVersion "0.2.0"
#endif

#ifndef SourceDir
  #define SourceDir "dist-win\PotePup"
#endif

#ifndef OutputDir
  #define OutputDir "dist-win"
#endif

#define AppName "PotePup"
#define AppPublisher "chanke17"
#define AppURL "https://github.com/chanke17/PotePup"
#define AppExeName "PotePup.exe"

[Setup]
AppId={{8F2A91E4-5C6D-4B21-9A0E-7D4C3E2B1A09}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
AllowNoIcons=yes
LicenseFile={#SourceDir}\LICENSE
OutputDir={#OutputDir}
OutputBaseFilename=PotePup-Windows-x64-Setup
SetupIconFile=potepup.ico
UninstallDisplayIcon={app}\{#AppExeName}
UninstallDisplayName={#AppName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ChangesAssociations=yes
CloseApplications=yes
RestartApplications=no
MinVersion=10.0.17763

[Languages]
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
chinesesimplified.TaskDesktop=创建桌面快捷方式
chinesesimplified.TaskAutostart=开机自动启动 PotePup
chinesesimplified.TaskAssoc=关联 .potepup / .potepup-kb 皮肤与键盘包文件
chinesesimplified.LaunchAfter=立即启动 PotePup 桌宠
chinesesimplified.WorkshopShortcut=PotePup 离线皮肤工坊
chinesesimplified.AdditionalGroup=附加图标与快捷选项:
english.TaskDesktop=Create a desktop shortcut
english.TaskAutostart=Launch PotePup automatically at Windows startup
english.TaskAssoc=Associate .potepup and .potepup-kb custom pack files
english.LaunchAfter=Launch PotePup now
english.WorkshopShortcut=PotePup Offline Skin Workshop
english.AdditionalGroup=Additional tasks:

[Tasks]
Name: "desktopicon"; Description: "{cm:TaskDesktop}"; GroupDescription: "{cm:AdditionalGroup}"
Name: "autostart"; Description: "{cm:TaskAutostart}"; GroupDescription: "{cm:AdditionalGroup}"; Flags: unchecked
Name: "fileassoc"; Description: "{cm:TaskAssoc}"; GroupDescription: "{cm:AdditionalGroup}"

[Files]
Source: "{#SourceDir}\PotePup.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceDir}\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\renderer\*"; DestDir: "{app}\renderer"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SourceDir}\workshop\*"; DestDir: "{app}\workshop"; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\{#AppExeName}"
Name: "{group}\{cm:WorkshopShortcut}"; Filename: "{app}\workshop\index.html"
Name: "{group}\{cm:UninstallProgram,{#AppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\{#AppExeName}"; Tasks: desktopicon

[Registry]
; Optional launch at login (matches native SettingsDialog HKCU Run key)
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "PotePup"; ValueData: """{app}\{#AppExeName}"""; Flags: uninsdeletevalue; Tasks: autostart

; .potepup custom skin pack file association (per-user HKCU\Software\Classes)
Root: HKCU; Subkey: "Software\Classes\.potepup"; ValueType: string; ValueName: ""; ValueData: "PotePup.SkinPack"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.SkinPack"; ValueType: string; ValueName: ""; ValueData: "PotePup Custom Skin Pack"; Flags: uninsdeletekey; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.SkinPack\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\{#AppExeName},0"; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.SkinPack\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Tasks: fileassoc

; .potepup-kb custom keyboard theme pack file association
Root: HKCU; Subkey: "Software\Classes\.potepup-kb"; ValueType: string; ValueName: ""; ValueData: "PotePup.KbTheme"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.KbTheme"; ValueType: string; ValueName: ""; ValueData: "PotePup Keyboard Theme Pack"; Flags: uninsdeletekey; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.KbTheme\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\{#AppExeName},0"; Tasks: fileassoc
Root: HKCU; Subkey: "Software\Classes\PotePup.KbTheme\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""; Tasks: fileassoc

[Run]
Filename: "{app}\{#AppExeName}"; Description: "{cm:LaunchAfter}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\PotePup\WebView2"
