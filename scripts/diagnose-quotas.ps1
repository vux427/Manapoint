<#
.SYNOPSIS
  Compare Antigravity quota requests and inspect Muse's quota response safely.
.DESCRIPTION
  Run on Windows with the same user as agy and muse. Reads their existing login
  into memory, never writes credentials, and never prints tokens or raw bodies.
  Only quota vocabulary, quota numbers, HTTP status and presence flags are emitted.
  Requires Windows PowerShell 5.1 or PowerShell 7; no tinyjs installation needed.
#>
[CmdletBinding()]
param([switch]$SkipAntigravity, [switch]$SkipMuse)

$ErrorActionPreference = 'Stop'

function Get-QuotaFraction($Value) {
    if (($Value -is [double] -or $Value -is [int] -or $Value -is [long] -or $Value -is [decimal]) -and
        $Value -ge 0 -and $Value -le 1) { return $Value }
    return $null
}

function Invoke-QuotaPost([string]$Url, [string]$Token, [string]$Agent, $Body, $ExtraHeaders = @{}) {
    $headers = @{ Authorization = "Bearer $Token"; Accept = 'application/json' }
    foreach ($key in $ExtraHeaders.Keys) { $headers[$key] = $ExtraHeaders[$key] }
    try {
        $response = Invoke-WebRequest -Uri $Url -Method Post -UseBasicParsing -TimeoutSec 20 `
            -UserAgent $Agent -Headers $headers -ContentType 'application/json' `
            -Body ($Body | ConvertTo-Json -Depth 8 -Compress)
        try { $data = $response.Content | ConvertFrom-Json }
        catch { return @{ status = [int]$response.StatusCode; error = 'non-json-response' } }
        return @{ status = [int]$response.StatusCode; data = $data }
    } catch {
        $status = 0
        if ($null -ne $_.Exception.Response) {
            try { $status = [int]$_.Exception.Response.StatusCode } catch {}
        }
        # Exception text and error bodies can include credentials. Never emit them.
        return @{ status = $status; error = 'request-failed' }
    }
}

function Get-SafeQuotaSummary($Result) {
    $status = $Result.status
    if ($status -isnot [int] -or $status -lt 100 -or $status -gt 599) { $status = 0 }
    $out = [ordered]@{ status = $status }
    if (-not $Result.ContainsKey('data')) { $out.error = 'request-failed'; return $out }
    $root = $Result.data
    if ($null -ne $root.response) { $root = $root.response }
    elseif ($null -ne $root.summary) { $root = $root.summary }
    $out.groups = @($root.groups | Where-Object { $null -ne $_ } | ForEach-Object {
        $group = $_
        [ordered]@{
            displayName = if ($group.displayName -is [string] -and $group.displayName -cin @('Gemini Models', 'Third Party Models')) { $group.displayName }
            buckets = @($group.buckets | Where-Object { $null -ne $_ } | ForEach-Object {
                [ordered]@{
                    disabled = if ($_.disabled -is [bool]) { $_.disabled }
                    remainingFraction = Get-QuotaFraction $_.remainingFraction
                    nestedFraction = Get-QuotaFraction $_.remaining.remainingFraction
                    oneofValue = if ($_.remaining.case -is [string] -and $_.remaining.case -ceq 'remainingFraction') {
                        Get-QuotaFraction $_.remaining.value
                    }
                }
            })
        }
    })
    return $out
}

$report = [ordered]@{ diagnosticVersion = 2 }

if (-not $SkipAntigravity) {
    try {
        if ([IntPtr]::Size -ne 8) { throw 'unsupported-architecture' }
        if (-not ('ManapointQuotaCredential' -as [type])) {
            Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ManapointQuotaCredential {
    [DllImport("advapi32.dll", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)]
    private static extern bool Read(string target, uint type, uint flags, out IntPtr credential);
    [DllImport("advapi32.dll")] private static extern void CredFree(IntPtr credential);
    public static string Load() {
        foreach (string target in new[] { "gemini:antigravity-unified", "gemini:antigravity" }) {
            IntPtr credential;
            if (!Read(target, 1, 0, out credential)) continue;
            try {
                int size = Marshal.ReadInt32(credential, 32);
                if (size <= 0) continue;
                IntPtr pointer = Marshal.ReadIntPtr(credential, 40);
                if (pointer == IntPtr.Zero) continue;
                byte[] bytes = new byte[size];
                Marshal.Copy(pointer, bytes, 0, size);
                try { return Encoding.UTF8.GetString(bytes); }
                finally { Array.Clear(bytes, 0, bytes.Length); }
            } finally { CredFree(credential); }
        }
        return null;
    }
}
'@
        }
        $entryText = [ManapointQuotaCredential]::Load()
        if (-not $entryText) { throw 'login-not-found' }
        $entry = $entryText.TrimStart([char]0xFEFF) | ConvertFrom-Json
        $entryText = $null
        $isUnified = $entry.unified -eq $true
        $extraHeaders = if ($entry.auth_method -is [string] -and $entry.auth_method.Trim().ToLowerInvariant() -eq 'consumer') {
            @{ 'X-Aicode-Account-Track' = 'consumer' }
        } else { @{} }
        if ($null -ne $entry.token) { $entry = $entry.token }
        $token = $entry.access_token
        $expired = $true
        if ($entry.expiry) {
            try { $expired = [DateTimeOffset]::Parse($entry.expiry) -le [DateTimeOffset]::UtcNow.AddMinutes(5) }
            catch { $expired = $true }
        }
        if (-not $token -or $expired) {
            if (-not $entry.refresh_token) { throw 'sign-in-required' }
            $legacyClient = @{
                client_id = '1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com'
                client_secret = ('GOCSPX-' + 'K58FWR486LdLJ1mLB8sXC4z6qDAf')
            }
            $unifiedClient = @{
                client_id = '884354919052-36trc1jjb3tguiac32ov6cod268c5blh.apps.googleusercontent.com'
                client_secret = ('GOCSPX-' + '9YQWpF7RWDC0QTdj-YxKMwR0ZtsX')
            }
            $clients = if ($isUnified) { @($unifiedClient, $legacyClient) } else { @($legacyClient, $unifiedClient) }
            $refresh = $null
            for ($i = 0; $i -lt $clients.Count; $i++) {
                $body = @{
                    client_id = $clients[$i].client_id
                    client_secret = $clients[$i].client_secret
                    grant_type = 'refresh_token'
                    refresh_token = $entry.refresh_token
                }
                try {
                    $refresh = Invoke-RestMethod -Uri 'https://oauth2.googleapis.com/token' -Method Post -TimeoutSec 20 `
                        -ContentType 'application/x-www-form-urlencoded' -Body $body
                    break
                } catch {
                    $errJson = $null
                    try {
                        if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
                            $errJson = $_.ErrorDetails.Message | ConvertFrom-Json
                        } elseif ($_.Exception.Response) {
                            $stream = $_.Exception.Response.GetResponseStream()
                            if ($stream) {
                                $reader = New-Object IO.StreamReader($stream)
                                $errJson = $reader.ReadToEnd() | ConvertFrom-Json
                                $reader.Dispose()
                            }
                        }
                    } catch { }
                    if ($errJson -and $errJson.error -eq 'unauthorized_client' -and $i -lt $clients.Count - 1) {
                        continue
                    }
                    throw
                }
            }
            $token = $refresh.access_token
            $refresh = $null
            if (-not $token) { throw 'sign-in-required' }
        }
        $entry = $null
        # Compare only the three client/host pairs used by the desktop collector.
        $cli = 'antigravity/cli/1.5.20 windows/amd64'
        $hub = 'antigravity/hub/2.24.0 windows/amd64'
        $daily = 'https://daily-cloudcode-pa.googleapis.com'
        $plain = 'https://cloudcode-pa.googleapis.com'
        $results = @()
        foreach ($attempt in @(@{ host=$daily; client=$cli }, @{ host=$daily; client=$hub }, @{ host=$plain; client=$cli })) {
            $result = Invoke-QuotaPost ($attempt.host + '/v1internal:retrieveUserQuotaSummary') $token $attempt.client @{} $extraHeaders
            $safe = Get-SafeQuotaSummary $result
            $safe.host = $attempt.host
            $safe.client = $attempt.client
            $results += $safe
            if ($result.status -in @(401,403,429) -or ($result.status -eq 200 -and $null -eq $result.data)) { break }
        }
        $report.antigravity = @{ responses = $results }
    } catch {
        $report.antigravity = @{ error = 'Could not inspect agy login or quota; no credentials were printed.' }
    } finally {
        $token = $null; $entry = $null; $entryText = $null; $result = $null
    }
}

if (-not $SkipMuse) {
    try {
        $authPath = $env:MUSE_AUTH_PATH
        if (-not $authPath) {
            $configRoot = $env:XDG_CONFIG_HOME
            if (-not $configRoot) { $configRoot = Join-Path $env:USERPROFILE '.config' }
            $authPath = Join-Path $configRoot 'muse/auth.json'
        }
        $auth = Get-Content -LiteralPath $authPath -Raw | ConvertFrom-Json
        $token = $auth.providers.meta.access_token
        if (-not $token -or -not $token.StartsWith('dca:')) { throw 'device-login-not-found' }
        $result = Invoke-QuotaPost 'https://api.meta.ai/muse-code/key' $token 'Manapoint' @{} @{ 'x-api-version' = '1.0.0' }
        $muse = [ordered]@{ status = $result.status }
        if ($result.ContainsKey('data')) {
            $muse.activeSubscription = $result.data.is_subs_active -is [bool] -and $result.data.is_subs_active
            $muse.hasUsage = $null -ne $result.data.subs_usage
        } else { $muse.error = $result.error }
        $report.muse = $muse
    } catch {
        $report.muse = @{ error = 'Could not inspect Muse device login or quota; no credentials were printed.' }
    } finally { $token = $null; $auth = $null; $result = $null }
}

$report | ConvertTo-Json -Depth 14
