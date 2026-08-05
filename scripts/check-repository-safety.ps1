[CmdletBinding()]
param(
    [ValidateRange(1, 500)]
    [int]$MaxFileSizeMB = 25
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (& git rev-parse --show-toplevel 2>$null).Trim()
if (-not $repositoryRoot) {
    throw 'This command must run inside a Git repository.'
}

Push-Location $repositoryRoot
try {
    $candidateFiles = @(& git ls-files --cached --others --exclude-standard)
    if ($LASTEXITCODE -ne 0) {
        throw 'Unable to enumerate the candidate repository files.'
    }

    $failures = [System.Collections.Generic.List[string]]::new()
    $secretPatterns = [ordered]@{
        'OpenRouter key' = '(?i)sk-or-v1-[A-Za-z0-9_-]{20,}'
        'GitHub token' = '(?i)(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})'
        'Google API key' = 'AIza[0-9A-Za-z_-]{30,}'
        'AWS access key' = 'AKIA[0-9A-Z]{16}'
        'Private key block' = '-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'
        'Non-placeholder critical environment value' = '(?im)^(?:OPENROUTER_API_KEY|DB_PASSWORD|REDIS_PASSWORD|JWT_SECRET|APP_KEY)[ \t]*=[ \t]*(?!(?:$|CHANGE|YOUR|GENERATE|base64:GENERATE|\$\{|<))[^ \t\r\n#]{12,}'
    }

    foreach ($relativePath in $candidateFiles) {
        $normalized = $relativePath.Replace('\', '/')
        $fileName = [System.IO.Path]::GetFileName($normalized)
        $absolutePath = Join-Path $repositoryRoot $relativePath

        # `git ls-files --cached` includes paths deleted from the working tree.
        # They are absent from a fresh snapshot and must not create false
        # positives while the user prepares the replacement repository.
        if (-not (Test-Path -LiteralPath $absolutePath -PathType Leaf)) {
            continue
        }

        if (($fileName -eq '.env' -or $fileName.StartsWith('.env.')) -and -not $fileName.EndsWith('.example')) {
            $failures.Add("Forbidden environment file: $normalized")
        }

        if ($normalized -match '(?i)(^|/)(backups?|tmp|graphify-out|external-datasets|node_modules|vendor|coverage|secrets|letsencrypt|\.vscode|\.agents|\.clinerules)/') {
            $failures.Add("Forbidden generated/private directory: $normalized")
        }

        if ($normalized -match '(?i)\.(?:pem|key|p12|pfx|dump|backup|sqlite|sqlite3|log)$') {
            $failures.Add("Forbidden secret/data file type: $normalized")
        }

        $file = Get-Item -LiteralPath $absolutePath
        if ($file.Length -gt ($MaxFileSizeMB * 1MB)) {
            $failures.Add("Oversized file ($([math]::Round($file.Length / 1MB, 2)) MiB): $normalized")
            continue
        }

        if ($file.Length -gt 5MB -or $normalized -match '(?i)\.(?:png|jpe?g|gif|webp|pdf|zip|gz|woff2?|ttf|ico)$') {
            continue
        }

        try {
            $content = Get-Content -Raw -LiteralPath $absolutePath -ErrorAction Stop
        } catch {
            continue
        }

        foreach ($entry in $secretPatterns.GetEnumerator()) {
            if ($content -match $entry.Value) {
                $failures.Add("$($entry.Key) pattern found in: $normalized")
            }
        }
    }

    if ($failures.Count -gt 0) {
        Write-Host 'Repository safety check FAILED:' -ForegroundColor Red
        $failures | Sort-Object -Unique | ForEach-Object { Write-Host " - $_" -ForegroundColor Red }
        exit 1
    }

    Write-Host "Repository safety check passed for $($candidateFiles.Count) candidate files." -ForegroundColor Green
    Write-Host 'This checks the candidate tree only; rotate leaked credentials and publish with fresh Git history.' -ForegroundColor Yellow
} finally {
    Pop-Location
}
