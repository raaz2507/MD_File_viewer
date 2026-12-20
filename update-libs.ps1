# Downloads the latest versions of viewer libraries into ./lib/ and updates ./lib/versions.json
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$LibDir = Join-Path $RootDir "lib"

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

Write-Host "Resolving latest package versions from jsDelivr..."
$markedVer = Get-LatestVersion "marked"
$mermaidVer = Get-LatestVersion "mermaid"
$katexVer = Get-LatestVersion "katex"
$hljsVer = Get-LatestVersion "@highlightjs/cdn-assets"
$roughVer = Get-LatestVersion "roughjs"

Write-Host "  marked:      $markedVer"
Write-Host "  mermaid:     $mermaidVer"
Write-Host "  katex:       $katexVer"
Write-Host "  highlightjs: $hljsVer"
Write-Host "  roughjs:     $roughVer"

# 1. Marked
Save-Asset "https://cdn.jsdelivr.net/npm/marked@$markedVer/lib/marked.umd.js" (Join-Path $LibDir "marked/marked.min.js")

# 2. Mermaid
Save-Asset "https://cdn.jsdelivr.net/npm/mermaid@$mermaidVer/dist/mermaid.min.js" (Join-Path $LibDir "mermaid/mermaid.min.js")

# 3. KaTeX (CSS + JS + Auto-Render + woff2 fonts)
$katexCssPath = Join-Path $LibDir "katex/katex.min.css"
Save-Asset "https://cdn.jsdelivr.net/npm/katex@$katexVer/dist/katex.min.css" $katexCssPath
Save-Asset "https://cdn.jsdelivr.net/npm/katex@$katexVer/dist/katex.min.js" (Join-Path $LibDir "katex/katex.min.js")
Save-Asset "https://cdn.jsdelivr.net/npm/katex@$katexVer/dist/contrib/auto-render.min.js" (Join-Path $LibDir "katex/contrib/auto-render.min.js")

$katexCss = Get-Content -Path $katexCssPath -Raw -Encoding UTF8
$fontMatches = [regex]::Matches($katexCss, "fonts/(KaTeX_[^)]+\.woff2)") | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
foreach ($fontFile in $fontMatches) {
	Save-Asset "https://cdn.jsdelivr.net/npm/katex@$katexVer/dist/fonts/$fontFile" (Join-Path $LibDir "katex/fonts/$fontFile")
}

# 4. Highlight.js
Save-Asset "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@$hljsVer/styles/github-dark.min.css" (Join-Path $LibDir "highlightjs/github-dark.min.css")
Save-Asset "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@$hljsVer/highlight.min.js" (Join-Path $LibDir "highlightjs/highlight.min.js")

# 5. Rough.js
Save-Asset "https://cdn.jsdelivr.net/npm/roughjs@$roughVer/bundled/rough.js" (Join-Path $LibDir "roughjs/rough.js")

# 6. Write versions manifest
$manifest = @{
	updatedAt = (Get-Date).ToUniversalTime().ToString("o")
	packages = @{
		marked = $markedVer
		mermaid = $mermaidVer
		katex = $katexVer
		"@highlightjs/cdn-assets" = $hljsVer
		roughjs = $roughVer
	}
}
$manifestJson = $manifest | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText((Join-Path $LibDir "versions.json"), $manifestJson, [System.Text.UTF8Encoding]::new($false))

Write-Host "Done! All libraries updated in ./lib/"
