$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$sdkVersion = '1.0.4370.26'
$cache = Join-Path $root '.cache\webview2'
$sdk = Join-Path $cache 'sdk'
$core = Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$winforms = Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$loader = Join-Path $sdk 'runtimes\win-x64\native\WebView2Loader.dll'
$release = Join-Path $root 'release\OurStory'

Write-Host '1/3  collect static game files'
node assemble-dist.cjs

if (-not (Test-Path $core)) {
  Write-Host '2/3  fetch WebView2 SDK'
  New-Item -ItemType Directory -Force $cache | Out-Null
  $nupkg = Join-Path $cache "Microsoft.Web.WebView2.$sdkVersion.nupkg"
  if (-not (Test-Path $nupkg)) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdkVersion/microsoft.web.webview2.$sdkVersion.nupkg" `
      -OutFile $nupkg -UseBasicParsing
  }
  $zip = Join-Path $cache 'sdk.zip'
  Copy-Item $nupkg $zip -Force
  if (Test-Path $sdk) { Remove-Item $sdk -Recurse -Force }
  Expand-Archive $zip -DestinationPath $sdk -Force
} else {
  Write-Host '2/3  WebView2 SDK already cached'
}

Write-Host '3/3  compile and package'
if (Test-Path $release) { Remove-Item $release -Recurse -Force }
New-Item -ItemType Directory -Force $release | Out-Null

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (-not (Test-Path $csc)) { throw 'csc.exe not found (.NET Framework 4.x is required)' }

$cscArgs = @(
  '/nologo',
  '/target:winexe',
  '/platform:x64',
  '/optimize+',
  '/win32icon:app\app.ico',
  '/win32manifest:app\app.manifest',
  '/reference:System.dll',
  '/reference:System.Core.dll',
  '/reference:System.Drawing.dll',
  '/reference:System.Windows.Forms.dll',
  ('/reference:' + $core),
  ('/reference:' + $winforms),
  ('/out:' + (Join-Path $release 'OurStory.exe')),
  'app\Program.cs'
)
& $csc $cscArgs
if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE" }

Copy-Item $core $release
Copy-Item $winforms $release
Copy-Item $loader $release
Copy-Item 'app\app.ico' $release
Copy-Item 'app\README.txt' $release
Copy-Item 'dist' (Join-Path $release 'dist') -Recurse

$bytes = (Get-ChildItem $release -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host ("built {0}  ({1:N1} MiB)" -f $release, ($bytes / 1MB))
