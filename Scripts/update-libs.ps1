# Smart Viewer Libraries Manager (pip list + npm outdated + selective updater)
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$LibDir = Join-Path $RootDir "app\lib"
$ManifestPath = Join-Path $LibDir "versions.json"

$Packages = @(
    "marked",
    "mermaid",
    "katex",
    "@highlightjs/cdn-assets",
    "roughjs"
)

function Get-LatestVersion {
    param([string]$PackageName)
    $url = "https://data.jsdelivr.com/v1/packages/npm/$PackageName/resolved"
    $res = Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 20
    return $res.version
}

function Save-Asset {
    param([string]$Url, [string]$DestPath)
    $parent = Split-Path -Parent $DestPath
    if (-not (Test-Path $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    Invoke-WebRequest -Uri $Url -OutFile $DestPath -UseBasicParsing -TimeoutSec 30
}

function Get-LocalManifest {
    if (Test-Path $ManifestPath) {
        try {
            $json = Get-Content -Path $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $map = @{}
            if ($json.packages) {
                $json.packages.PSObject.Properties | ForEach-Object {
                    $map[$_.Name] = $_.Value
                }
            }
            return $map
        } catch {
            return @{}
        }
    }
    return @{}
}

function Show-InstalledList {
    $localVersions = Get-LocalManifest
    $list = @()

    foreach ($pkg in $Packages) {
        $ver = if ($localVersions.ContainsKey($pkg)) { $localVersions[$pkg] } else { "Not Installed" }
        $list += [PSCustomObject]@{
            Package           = $pkg
            Installed_Version = $ver
        }
    }

    Write-Host "`n--- Installed Libraries (Offline) ---" -ForegroundColor Cyan
    $list | Format-Table -AutoSize | Out-Host
}

function Update-PackageAssets {
    param([string]$PackageName, [string]$Version)

    Write-Host "`n  -> Updating $PackageName to v$Version..." -ForegroundColor Cyan

    switch ($PackageName) {
        "marked" {
            Save-Asset "https://cdn.jsdelivr.net/npm/marked@$Version/lib/marked.umd.js" (Join-Path $LibDir "marked/marked.min.js")
        }
        "mermaid" {
            Save-Asset "https://cdn.jsdelivr.net/npm/mermaid@$Version/dist/mermaid.min.js" (Join-Path $LibDir "mermaid/mermaid.min.js")
        }
        "katex" {
            $katexCssPath = Join-Path $LibDir "katex/katex.min.css"
            Save-Asset "https://cdn.jsdelivr.net/npm/katex@$Version/dist/katex.min.css" $katexCssPath
            Save-Asset "https://cdn.jsdelivr.net/npm/katex@$Version/dist/katex.min.js" (Join-Path $LibDir "katex/katex.min.js")
            Save-Asset "https://cdn.jsdelivr.net/npm/katex@$Version/dist/contrib/auto-render.min.js" (Join-Path $LibDir "katex/contrib/auto-render.min.js")

            $katexCss = Get-Content -Path $katexCssPath -Raw -Encoding UTF8
            $fontMatches = [regex]::Matches($katexCss, "fonts/(KaTeX_[^)]+\.woff2)") | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
            foreach ($fontFile in $fontMatches) {
                Save-Asset "https://cdn.jsdelivr.net/npm/katex@$Version/dist/fonts/$fontFile" (Join-Path $LibDir "katex/fonts/$fontFile")
            }
        }
        "@highlightjs/cdn-assets" {
            Save-Asset "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@$Version/styles/github-dark.min.css" (Join-Path $LibDir "highlightjs/github-dark.min.css")
            Save-Asset "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@$Version/highlight.min.js" (Join-Path $LibDir "highlightjs/highlight.min.js")
        }
        "roughjs" {
            Save-Asset "https://cdn.jsdelivr.net/npm/roughjs@$Version/bundled/rough.js" (Join-Path $LibDir "roughjs/rough.js")
        }
    }
    Write-Host "  [OK] $PackageName updated." -ForegroundColor Green
}

function Compare-Packages {
    $localVersions = Get-LocalManifest
    $report = @()

    Write-Host "`nChecking package versions from jsDelivr..." -ForegroundColor Yellow
    foreach ($pkg in $Packages) {
        $current = if ($localVersions.ContainsKey($pkg)) { $localVersions[$pkg] } else { "Missing" }
        $latest = Get-LatestVersion $pkg

        $status = if ($current -eq "Missing") {
            "Missing"
        } elseif ($current -ne $latest) {
            "Outdated"
        } else {
            "Up to date"
        }

        $report += [PSCustomObject]@{
            Package = $pkg
            Current = $current
            Latest  = $latest
            Status  = $status
        }
    }

    Write-Host "`n--- Update Check (like npm outdated) ---" -ForegroundColor Cyan
    $report | Format-Table -AutoSize | Out-Host
    return ,$report
}
# Helper function for Option 2 & 3 so logic repeat na ho
function Invoke-UpdateWorkflow {
    param([bool]$ApplyUpdates = $false)

    $report = Compare-Packages
    $toUpdate = @($report | Where-Object { $_.Status -ne "Up to date" })

    if ($toUpdate.Count -eq 0) {
        Write-Host "All libraries are already up to date! Nothing to download." -ForegroundColor Green
        return
    }

    if (-not $ApplyUpdates) {
        Write-Host "$($toUpdate.Count) package(s) need an update. Select option 3 to update them." -ForegroundColor Yellow
        return
    }

    $confirm = Read-Host "Do you want to download and update $($toUpdate.Count) package(s)? (Y/N)"
    if ($confirm -ne "Y" -and $confirm -ne "y") {
        Write-Host "Update cancelled." -ForegroundColor Yellow
        return
    }

    $localVersions = Get-LocalManifest
    foreach ($item in $toUpdate) {
        Update-PackageAssets -PackageName $item.Package -Version $item.Latest
        $localVersions[$item.Package] = $item.Latest
    }

    $manifest = @{
        updatedAt = (Get-Date).ToUniversalTime().ToString("o")
        packages  = $localVersions
    }
    $manifestJson = $manifest | ConvertTo-Json -Depth 4
    if (-not (Test-Path $LibDir)) {
        New-Item -ItemType Directory -Path $LibDir -Force | Out-Null
    }
    [System.IO.File]::WriteAllText($ManifestPath, $manifestJson, [System.Text.UTF8Encoding]::new($false))

    Write-Host "`nDone! Updated $($toUpdate.Count) package(s) and saved ./app/lib/versions.json" -ForegroundColor Green
}

# --- Dictionary (Hashtable) Mapping ---
$menuActions = @{
    "1" = { Show-InstalledList }
    "2" = { Invoke-UpdateWorkflow -ApplyUpdates $false }
    "3" = { Invoke-UpdateWorkflow -ApplyUpdates $true }
    "Q" = {
        Write-Host "Exiting..."
        $script:running = $false
    }
}

# --- Main Loop ---
$script:running = $true

while ($script:running) {
    Clear-Host
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "   Viewer Libraries Manager (Smart)     " -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "1. List installed libs (like pip list - Offline)"
    Write-Host "2. Check for updates (like npm outdated)"
    Write-Host "3. Check & Update outdated/missing libs"
    Write-Host "Q. Quit"
    Write-Host ""

    $choice = (Read-Host "Select an option (1, 2, 3, or Q)").Trim()

    if ($menuActions.ContainsKey($choice)) {
        & $menuActions[$choice]
    }
    else {
        Write-Host "Invalid option. Please choose 1, 2, 3, or Q." -ForegroundColor Red
    }

    if ($script:running) {
        Write-Host ""
        Read-Host "Press Enter to return to the main menu" | Out-Null
    }
}
