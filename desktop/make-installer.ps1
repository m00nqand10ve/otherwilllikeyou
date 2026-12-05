param([string]$Makensis = $env:MAKENSIS)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Test-Path 'release\OurStory\OurStory.exe')) {
  throw 'release\OurStory is missing. Run build.ps1 first.'
}

# NSIS expects a UTF-8 BOM for Unicode scripts with Chinese text.
$nsi = Join-Path $root 'installer.nsi'
$bytes = [System.IO.File]::ReadAllBytes($nsi)
if ($bytes.Length -lt 3 -or $bytes[0] -ne 0xEF -or $bytes[1] -ne 0xBB -or $bytes[2] -ne 0xBF) {
  $text = [System.IO.File]::ReadAllText($nsi, [System.Text.Encoding]::UTF8)
  [System.IO.File]::WriteAllText($nsi, $text, (New-Object System.Text.UTF8Encoding($true)))
}

if (-not $Makensis) {
  $found = Get-Command makensis.exe -ErrorAction SilentlyContinue
  if ($found) { $Makensis = $found.Source }
}

$nsisVersion = '3.11'
$cache = Join-Path $root '.cache\nsis'
if (-not $Makensis) {
  $cached = Join-Path $cache "nsis-$nsisVersion\makensis.exe"
  if (-not (Test-Path $cached)) {
    New-Item -ItemType Directory -Force $cache | Out-Null
    $zip = Join-Path $cache "nsis-$nsisVersion.zip"
    if (-not (Test-Path $zip)) {
      Write-Host "downloading NSIS $nsisVersion"
      Invoke-WebRequest "https://downloads.sourceforge.net/project/nsis/NSIS%203/$nsisVersion/nsis-$nsisVersion.zip" `
        -OutFile $zip -UseBasicParsing
    }
    $zipBytes = [System.IO.File]::ReadAllBytes($zip)
    if ($zipBytes.Length -lt 2 -or $zipBytes[0] -ne 0x50 -or $zipBytes[1] -ne 0x4B) {
      throw "NSIS download is not a zip (SourceForge may block automated downloads). Install NSIS and pass -Makensis <path>, or set MAKENSIS."
    }
    Expand-Archive $zip -DestinationPath $cache -Force
  }
  $Makensis = $cached
}

Write-Host "building installer with $Makensis"
& $Makensis /V2 'installer.nsi'
if ($LASTEXITCODE -ne 0) { throw "makensis failed with exit code $LASTEXITCODE" }

$out = Join-Path $root 'release\OurStory-0.2.0-win64-setup.exe'
if (-not (Test-Path $out)) { throw 'installer was not produced' }
$mb = (Get-Item $out).Length / 1MB
Write-Host ("installer ready: {0} ({1:N1} MiB)" -f $out, $mb)
