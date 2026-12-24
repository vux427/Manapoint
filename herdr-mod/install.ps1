<#
.SYNOPSIS
  Install Manapoint embedded usage mod for Herdr Desktop.

.DESCRIPTION
  Installs the Manapoint status bar mod, usage details popup mod, and the
  "manapoint" layout into ~/.config/herdr-app/. If Herdr is running, switches
  to the layout immediately.
  Supports both local file execution and one-liner remote execution:
    irm https://raw.githubusercontent.com/vux427/Manapoint/master/herdr-mod/install.ps1 | iex
#>

[CmdletBinding()]
param(
  [string]$HerdrHome = ""
)

$ErrorActionPreference = 'Stop'
if (-not $HerdrHome) {
  $HerdrHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
}

$scriptDir = $PSScriptRoot
$scratch = $null
try {
  # Source checkouts consume the same verified artifact as the portable build.
  # Only a command piped into PowerShell downloads a release.
  $checkout = $scriptDir -and (Test-Path -LiteralPath (Join-Path $scriptDir 'shared'))
  if (-not $scriptDir -or $checkout) {
    $scratch = Join-Path ([IO.Path]::GetTempPath()) ("manapoint-herdr-" + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $scratch | Out-Null
    if ($checkout) {
      $repo = Split-Path -Parent $scriptDir
      $version = (Get-Content -LiteralPath "$repo/manapoint/tinyjs.json" -Raw | ConvertFrom-Json).version
      $archive = Join-Path $repo "dist/Manapoint-$version-win.zip"
      $metadata = Join-Path $repo 'dist/manifest.json'
      $hint = 'Build this checkout first with pwsh -File scripts/release.ps1'
      if (!(Test-Path -LiteralPath $archive) -or !(Test-Path -LiteralPath $metadata)) { throw $hint }
      $manifest = Get-Content -LiteralPath $metadata -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($manifest.version -ne $version) { throw $hint }
    } else {
      $manifest = Invoke-RestMethod -Uri "https://github.com/vux427/Manapoint/releases/latest/download/manifest.json"
      if (-not $manifest.win.url) { throw 'Missing Windows package URL' }
      $archive = Join-Path $scratch 'package.zip'
      Invoke-WebRequest -Uri $manifest.win.url -OutFile $archive -UseBasicParsing
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine $manifest.win.sha256) {
      throw 'Release package SHA-256 verification failed'
    }
    Expand-Archive -LiteralPath $archive -DestinationPath $scratch
    $scriptDir = Join-Path $scratch 'Manapoint\herdr-mod'
  }
  $required = @('layouts/manapoint.json', 'mods/manapoint-status/bin/manapoint-cli.exe')
  foreach ($mod in 'manapoint-status', 'manapoint-popup') {
    foreach ($file in 'main.js', 'mod.json', 'data.js', 'format.js') {
      $required += "mods/$mod/$file"
    }
    # Released mods with inline provider metadata have no generated catalog.
    $modules = @("$scriptDir/mods/$mod/main.js", "$scriptDir/mods/$mod/format.js")
    if ($checkout -or (Select-String -LiteralPath $modules -SimpleMatch './providers.js' -Quiet)) {
      $required += "mods/$mod/providers.js"
    }
  }
  foreach ($file in $required) {
    if (!(Test-Path -LiteralPath (Join-Path $scriptDir $file) -PathType Leaf)) {
      throw "Incomplete Herdr package. Missing $file. Rebuild with pwsh -File scripts/release.ps1"
    }
  }

  $destMods = Join-Path $HerdrHome 'mods'
  # The layout is built from the sheet mods that Herdr has shipped since 0.1.19.
  # Herdr writes installed.json on its first start, so a fresh home passes.
  if ((Test-Path -LiteralPath (Join-Path $HerdrHome 'installed.json')) -and
      !(Test-Path -LiteralPath (Join-Path $destMods 'sheet-side/main.js'))) {
    throw 'Manapoint needs Herdr Desktop 0.1.19 or later. Update Herdr and run this again.'
  }
  $destLayouts = Join-Path $HerdrHome 'layouts'
  New-Item -ItemType Directory -Force -Path $destMods, $destLayouts | Out-Null
  foreach ($mod in 'manapoint-status', 'manapoint-popup') {
    Copy-Item -LiteralPath (Join-Path $scriptDir "mods/$mod") -Destination $destMods -Recurse -Force
  }
  Copy-Item -LiteralPath (Join-Path $scriptDir 'layouts/manapoint.json') -Destination $destLayouts -Force
} finally {
  if ($scratch -and (Test-Path -LiteralPath $scratch)) {
    $target = (Resolve-Path -LiteralPath $scratch).Path
    if ((Split-Path -Parent $target) -eq [IO.Path]::GetTempPath().TrimEnd('\','/') -and
        (Split-Path -Leaf $target) -match '^manapoint-herdr-[a-f0-9]{32}$') {
      Remove-Item -LiteralPath $target -Recurse -Force
    }
  }
}

# Verify mod with herdr-app check if available
$herdrApp = Get-Command herdr-app -ErrorAction SilentlyContinue
if ($null -ne $herdrApp) {
  Write-Host "==> Verifying Herdr mods" -ForegroundColor Cyan
  # herdr-app is a GUI-subsystem program. PowerShell waits for it and sets
  # LASTEXITCODE only when its output is piped.
  foreach ($mod in 'manapoint-status', 'manapoint-popup') {
    & herdr-app check (Join-Path $destMods $mod) | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Herdr check failed for $mod" }
  }

  # Without an open window there is no status, and the switch below reports it.
  $shown = $null
  try { $shown = ((& herdr-app status 2>$null | Out-String) | ConvertFrom-Json).layout } catch { }

  Write-Host "==> Switching Herdr layout to manapoint" -ForegroundColor Green
  & herdr-app do layout.switch --name manapoint | Out-Host
  if ($LASTEXITCODE -eq 0) {
    # The quota bar now writes a copy of every other layout. Return to the one
    # that was shown, with the bar.
    if ($shown -and $shown -ne 'main' -and $shown -notlike 'manapoint*') { $shown = "manapoint-$shown" }
    if ($shown -like 'manapoint-*') {
      $copy = Join-Path $destLayouts "$shown.json"
      for ($i = 0; $i -lt 20 -and !(Test-Path -LiteralPath $copy); $i++) { Start-Sleep -Milliseconds 500 }
      # A layout that already holds the bar has no copy.
      if (!(Test-Path -LiteralPath $copy)) { $shown = $shown -replace '^manapoint-', '' }
      & herdr-app do layout.switch --name $shown | Out-Host
    }
  } else {
    Write-Warning 'Could not switch the layout. Open Herdr and pick Manapoint in Settings > Look.'
  }
} else {
  Write-Host "Done: launch Herdr and switch to the manapoint layout." -ForegroundColor Green
}

Write-Host "==> Manapoint Herdr embedded mod installed successfully!" -ForegroundColor Green
