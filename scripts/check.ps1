# Offline acceptance for a checkout. No tinyjs, installed subscriptions or signing keys.
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if ([version](node -p 'process.versions.node') -lt [version]'22.16.0') { throw 'Use Node.js 22.16.0 or later' }
    $tests = @(Get-ChildItem -LiteralPath 'manapoint/test' -Filter '*.test.mjs' -File | ForEach-Object FullName)
    if (-not $tests.Count) { throw 'No tests found' }
    $scripts = Get-ChildItem -LiteralPath 'scripts','herdr-mod' -File -Filter '*.ps1'
    foreach ($file in $scripts) {
        $errors = $null
        $null = [System.Management.Automation.Language.Parser]::ParseFile($file.FullName, [ref]$null, [ref]$errors)
        if ($errors) { throw "$($file.Name) failed to parse. $errors" }
    }
    node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "$PSScriptRoot/sync-icue.mjs" --check
    if ($LASTEXITCODE -ne 0) { throw 'Widget catalog check failed' }
    $report = node --test --test-reporter=spec @tests 2>&1
    if ($LASTEXITCODE -ne 0) {
        $report | Write-Output
        throw "Node tests failed ($LASTEXITCODE)"
    }
    $report | Select-Object -Last 8
    & "$PSScriptRoot/diagnose-quotas.test.ps1"
} finally { Pop-Location }
