@echo off
setlocal enabledelayedexpansion

REM ===========================================================================
REM PotePup Windows x64 Release Build & Packaging Script
REM Builds PotePup.exe (MSVC x64 Release), runs C++17 unit tests, stages
REM dist-win\PotePup\ (PotePup.exe, renderer\, workshop\, LICENSE), and builds:
REM   - dist-win\PotePup-Windows-x64-portable.zip
REM   - dist-win\PotePup-Windows-x64-Setup.exe (when Inno Setup 6 ISCC.exe exists)
REM ===========================================================================

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
for %%I in ("%ROOT%\..\..") do set "REPO_ROOT=%%~fI"

set "APP_VERSION=%~1"
if "%APP_VERSION%"=="" set "APP_VERSION=0.2.0"

set "WEBVIEW2_VER=1.0.2903.40"
set "WV2_DIR=%ROOT%\third_party\webview2"
set "BUILD_DIR=%ROOT%\build"
set "DIST_ROOT=%ROOT%\dist-win"
set "STAGE_DIR=%DIST_ROOT%\PotePup"

echo ==> [1/6] Running copyright isolation scan...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$pat=('source'+'_original')+'|'+('dog'+'_svg')+'|'+('dog'+'_assets')+'|'+('8906'+'294')+'|'+('png'+'tree')+'|'+('588'+'ku');" ^
  "$dirs=@('%ROOT%\src','%ROOT%\tests','%REPO_ROOT%\app\renderer','%REPO_ROOT%\workshop');" ^
  "foreach($d in $dirs){ if(Test-Path $d){" ^
  "  if(Get-ChildItem $d -Recurse -File | Where-Object {$_.Name -match $pat}){ throw \"Forbidden filename in $d\" }" ^
  "  if(Get-ChildItem $d -Recurse -File | Where-Object {$_.Extension -in '.h','.hpp','.cpp','.c','.js','.html','.css','.rc','.iss','.bat','.ps1'} | Select-String -Pattern $pat -CaseSensitive:$false){ throw \"Forbidden content in $d\" }" ^
  "}}; Write-Host '    Copyright isolation scan passed (0 hits).'"
if errorlevel 1 exit /b 1

echo ==> [2/6] Ensuring Microsoft.Web.WebView2 SDK (%WEBVIEW2_VER%)...
if not exist "%WV2_DIR%\build\native\include\WebView2.h" (
    mkdir "%WV2_DIR%" 2>nul
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
      "$ErrorActionPreference='Stop';" ^
      "$zip='%WV2_DIR%\wv2.zip';" ^
      "Invoke-WebRequest -Uri 'https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/%WEBVIEW2_VER%' -OutFile $zip -UseBasicParsing;" ^
      "Expand-Archive -Path $zip -DestinationPath '%WV2_DIR%' -Force;" ^
      "Remove-Item $zip -Force"
    if errorlevel 1 exit /b 1
)

echo ==> [3/6] Configuring and building PotePup x64 Release (CMake + MSVC)...
cmake -S "%ROOT%" -B "%BUILD_DIR%" -A x64 ^
    "-DWEBVIEW2_SDK_DIR=%WV2_DIR%" ^
    "-DPOTEPUP_BUILD_TESTS=ON"
if errorlevel 1 exit /b 1

cmake --build "%BUILD_DIR%" --config Release --parallel
if errorlevel 1 exit /b 1

echo ==> [4/6] Running Windows C++17 unit tests...
if exist "%BUILD_DIR%\Release\potepup_win_core_tests.exe" (
    "%BUILD_DIR%\Release\potepup_win_core_tests.exe"
) else (
    "%BUILD_DIR%\potepup_win_core_tests.exe"
)
if errorlevel 1 exit /b 1

echo ==> [5/6] Staging %STAGE_DIR% (PotePup.exe + renderer + workshop + LICENSE)...
if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%"
mkdir "%STAGE_DIR%"

if exist "%BUILD_DIR%\Release\PotePup.exe" (
    copy /y "%BUILD_DIR%\Release\PotePup.exe" "%STAGE_DIR%\PotePup.exe" >nul
) else (
    copy /y "%BUILD_DIR%\PotePup.exe" "%STAGE_DIR%\PotePup.exe" >nul
)
if errorlevel 1 exit /b 1

if exist "%WV2_DIR%\build\native\x64\WebView2Loader.dll" (
    copy /y "%WV2_DIR%\build\native\x64\WebView2Loader.dll" "%STAGE_DIR%\WebView2Loader.dll" >nul
)

copy /y "%REPO_ROOT%\LICENSE" "%STAGE_DIR%\LICENSE" >nul

if not exist "%REPO_ROOT%\app\renderer\index.html" (
    echo [ERROR] Missing %REPO_ROOT%\app\renderer\index.html
    exit /b 1
)
xcopy /e /i /q /y "%REPO_ROOT%\app\renderer" "%STAGE_DIR%\renderer" >nul
if exist "%STAGE_DIR%\renderer\assets\pets" rmdir /s /q "%STAGE_DIR%\renderer\assets\pets"
if exist "%STAGE_DIR%\renderer\assets\potepup-app-icon-1024.png" del /q "%STAGE_DIR%\renderer\assets\potepup-app-icon-1024.png"
if exist "%STAGE_DIR%\renderer\js\breed_vectors.js" del /q "%STAGE_DIR%\renderer\js\breed_vectors.js"

if exist "%REPO_ROOT%\workshop\index.html" (
    mkdir "%STAGE_DIR%\workshop" 2>nul
    for %%F in (index.html workshop.css workshop.js brand-icon.png sponsor-qr.webp) do (
        if exist "%REPO_ROOT%\workshop\%%F" copy /y "%REPO_ROOT%\workshop\%%F" "%STAGE_DIR%\workshop\%%F" >nul
    )
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
      "$p='%STAGE_DIR%\workshop\index.html';" ^
      "$c=[System.IO.File]::ReadAllText($p,[System.Text.Encoding]::UTF8);" ^
      "$c=$c.Replace('data-renderer-base=\"\"','data-renderer-base=\"../renderer/js/\"');" ^
      "[System.IO.File]::WriteAllText($p,$c,[System.Text.UTF8Encoding]::new($false))"
)

echo ==> [6/6] Packaging Portable ZIP & Inno Setup Installer...
set "ZIP_OUT=%DIST_ROOT%\PotePup-Windows-x64-portable.zip"
if exist "%ZIP_OUT%" del /q "%ZIP_OUT%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Compress-Archive -Path '%STAGE_DIR%' -DestinationPath '%ZIP_OUT%' -Force"
if errorlevel 1 exit /b 1
echo     Built portable archive: %ZIP_OUT%

set "ISCC_EXE="
where iscc >nul 2>&1
if not errorlevel 1 (
    for /f "delims=" %%P in ('where iscc') do set "ISCC_EXE=%%P"
)
if "%ISCC_EXE%"=="" if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if "%ISCC_EXE%"=="" if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles%\Inno Setup 6\ISCC.exe"

if not "%ISCC_EXE%"=="" (
    echo     Compiling Inno Setup 6 installer with %ISCC_EXE%...
    "%ISCC_EXE%" /DAppVersion="%APP_VERSION%" /DSourceDir="%STAGE_DIR%" /DOutputDir="%DIST_ROOT%" "%ROOT%\installer.iss"
    if errorlevel 1 exit /b 1
    echo     Built Setup installer: %DIST_ROOT%\PotePup-Windows-x64-Setup.exe
) else (
    echo     [INFO] ISCC.exe not found on PATH; skipping Setup.exe (install Inno Setup 6 to build installer).
)

echo ==> Windows build and packaging complete!
endlocal
exit /b 0
