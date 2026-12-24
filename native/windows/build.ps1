#Requires -Version 5.1
<#
.SYNOPSIS
  One-click Release x64 build & staging script for PotePup Windows (C++17 + Win32 + WebView2).
.DESCRIPTION
  1. Scans native/windows and app/renderer for copyright isolation tokens (0 hits required).
  2. Automatically downloads Microsoft.Web.WebView2 NuGet SDK if not already present.
  3. Configures & compiles Release x64 PotePup.exe and pure C++ unit tests via CMake.
  4. Runs potepup_win_core_tests.exe.
  5. Stages dist/PotePup-Windows-x64/ with PotePup.exe + bundled app/renderer/.
#>
param(
    [string]$WebView2Version = "1.0.2903.40",
    [string]$BuildType = "Release",
    [switch]$CreateZip
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Resolve-Path (Join-Path $Root "..\..")
$RendererSrc = Join-Path $RepoRoot "app\renderer"
$ThirdPartyDir = Join-Path $Root "third_party\webview2"
$BuildDir = Join-Path $Root "build"
$DistDir = Join-Path $Root "dist\PotePup-Windows-x64"

Write-Host "==> Step 1: Copyright isolation scan..."
$tok1 = "source" + "_original"
$tok2 = "dog" + "_svg"
$tok3 = "dog" + "_assets"
$tok4 = "8906" + "294"
$tok5 = "png" + "tree"
$tok6 = "588" + "ku"
$forbiddenPattern = "$tok1|$tok2|$tok3|$tok4|$tok5|$tok6"

foreach ($scanDir in @((Join-Path $Root "src"), (Join-Path $Root "tests"), $RendererSrc)) {
    if (Test-Path $scanDir) {
        $badFiles = Get-ChildItem -Path $scanDir -Recurse -File | Where-Object { $_.Name -match $forbiddenPattern }
        if ($badFiles) {
            throw "Copyright isolation violation (filename) in $scanDir"
        }
        $badMatches = Get-ChildItem -Path $scanDir -Recurse -File |
            Where-Object { $_.Extension -in ".h",".hpp",".cpp",".c",".js",".html",".css",".md",".txt",".cmake",".ps1" } |
            Select-String -Pattern $forbiddenPattern -CaseSensitive:$false
        if ($badMatches) {
            throw "Copyright isolation violation (content) in $scanDir"
        }
    }
}
Write-Host "    Copyright isolation check passed (0 hits)."

Write-Host "==> Step 2: Ensuring Microsoft.Web.WebView2 SDK ($WebView2Version)..."
$wv2Header = Join-Path $ThirdPartyDir "build\native\include\WebView2.h"
if (-not (Test-Path $wv2Header)) {
    New-Item -ItemType Directory -Force -Path $ThirdPartyDir | Out-Null
    $nupkgPath = Join-Path $ThirdPartyDir "Microsoft.Web.WebView2.$WebView2Version.zip"
    $downloadUrl = "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$WebView2Version"
    Write-Host "    Downloading WebView2 SDK from NuGet..."
    Invoke-WebRequest -Uri $downloadUrl -OutFile $nupkgPath -UseBasicParsing
    Expand-Archive -Path $nupkgPath -DestinationPath $ThirdPartyDir -Force
    Remove-Item $nupkgPath -Force
}

if (-not (Test-Path $wv2Header)) {
    throw "Failed to locate WebView2.h at $wv2Header"
}

Write-Host "==> Step 3: Configuring & building PotePup ($BuildType x64)..."
cmake -S $Root -B $BuildDir -A x64 `
    "-DWEBVIEW2_SDK_DIR=$ThirdPartyDir" `
    "-DPOTEPUP_BUILD_TESTS=ON"
cmake --build $BuildDir --config $BuildType --parallel

Write-Host "==> Step 4: Running pure C++17 unit tests..."
$testExe = Join-Path $BuildDir "$BuildType\potepup_win_core_tests.exe"
if (-not (Test-Path $testExe)) {
    $testExe = Join-Path $BuildDir "potepup_win_core_tests.exe"
}
& $testExe

Write-Host "==> Step 5: Staging distribution folder..."
if (Test-Path $DistDir) { Remove-Item -Recurse -Force $DistDir }
New-Item -ItemType Directory -Force -Path $DistDir | Out-Null

$exeSrc = Join-Path $BuildDir "$BuildType\PotePup.exe"
if (-not (Test-Path $exeSrc)) {
    $exeSrc = Join-Path $BuildDir "PotePup.exe"
}
Copy-Item $exeSrc (Join-Path $DistDir "PotePup.exe") -Force

$loaderDll = Join-Path $ThirdPartyDir "build\native\x64\WebView2Loader.dll"
if (Test-Path $loaderDll) {
    Copy-Item $loaderDll (Join-Path $DistDir "WebView2Loader.dll") -Force
}

if (Test-Path (Join-Path $RendererSrc "index.html")) {
    Copy-Item -Recurse -Force $RendererSrc (Join-Path $DistDir "renderer")
    foreach ($devPath in @("assets\pets", "assets\potepup-app-icon-1024.png", "js\breed_vectors.js")) {
        $p = Join-Path (Join-Path $DistDir "renderer") $devPath
        if (Test-Path $p) { Remove-Item -Recurse -Force $p }
    }
} else {
    Write-Warning "app/renderer/index.html not found; copy app/renderer next to PotePup.exe before running."
}

$WorkshopSrc = Join-Path $RepoRoot "workshop"
if (Test-Path (Join-Path $WorkshopSrc "index.html")) {
    $wsDest = Join-Path $DistDir "workshop"
    New-Item -ItemType Directory -Force -Path $wsDest | Out-Null
    foreach ($wf in @("index.html","workshop.css","workshop.js","brand-icon.png","sponsor-qr.webp")) {
        $srcF = Join-Path $WorkshopSrc $wf
        if (Test-Path $srcF) { Copy-Item $srcF (Join-Path $wsDest $wf) -Force }
    }
    $wsHtml = Join-Path $wsDest "index.html"
    $txt = [System.IO.File]::ReadAllText($wsHtml, [System.Text.Encoding]::UTF8)
    $txt = $txt.Replace('data-renderer-base=""', 'data-renderer-base="../renderer/js/"')
    [System.IO.File]::WriteAllText($wsHtml, $txt, [System.Text.UTF8Encoding]::new($false))
}

$licenseSrc = Join-Path $RepoRoot "LICENSE"
if (Test-Path $licenseSrc) {
    Copy-Item $licenseSrc (Join-Path $DistDir "LICENSE") -Force
}

if ($CreateZip) {
    $zipOut = Join-Path $Root "dist\PotePup-Windows-x64-portable.zip"
    if (Test-Path $zipOut) { Remove-Item $zipOut -Force }
    Compress-Archive -Path (Join-Path $DistDir "*") -DestinationPath $zipOut -Force
    Write-Host "==> Packaged zip: $zipOut"
}

Write-Host "==> Build complete! Output: $DistDir\PotePup.exe"
