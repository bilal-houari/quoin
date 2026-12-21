[CmdletBinding()]
param(
    [string] $BinDir = $env:QUOIN_BIN_DIR,
    [string] $Version,
    [string] $Archive,
    [switch] $Uninstall,
    [switch] $DryRun,
    [switch] $Yes
)

$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/bilal-houari/quoin'
$pandocVersion = '3.8.3'
$typstVersion = '0.14.2'
if (-not $BinDir) { $BinDir = Join-Path $env:LOCALAPPDATA 'Quoin\bin' }

if ($Uninstall) {
    if ($Version -or $Archive) { throw '-Version and -Archive are for installation.' }
    if (-not (Test-Path -LiteralPath $BinDir -PathType Container)) { throw "No Quoin installation in $BinDir." }
} else {
    if ($DryRun -or $Yes) { throw '-DryRun and -Yes require -Uninstall.' }
    if ($Version -and $Archive) { throw 'Choose -Version or -Archive.' }
    [void][System.IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BinDir))
}
$BinDir = (Resolve-Path -LiteralPath $BinDir).ProviderPath
$binary = Join-Path $BinDir 'quoin.exe'
$receipt = Join-Path $BinDir '.quoin-install'
$runtime = Join-Path $BinDir '.quoin-runtime'
$lock = Join-Path $BinDir '.quoin-install.lock'

function Get-Fingerprint([string] $Path) {
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Assert-PlainItem([string] $Path) {
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Refusing to use linked path $Path."
    }
}

function Get-VerifiedFile([string] $Url, [string] $Destination, [string] $Hash) {
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Destination
    if ((Get-Fingerprint $Destination) -ne $Hash) { throw "Checksum did not match for $Url." }
}

function Copy-ZipExecutable([string] $ZipPath, [string] $Name, [string] $Destination) {
    $zip = [IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $entries = @($zip.Entries | Where-Object { $_.Name -ceq $Name -and $_.Length -gt 0 })
        if ($entries.Count -ne 1) { throw "Expected exactly one $Name in $ZipPath." }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entries[0], $Destination)
    } finally {
        $zip.Dispose()
    }
}

function Publish-File([string] $Source, [string] $Destination) {
    Assert-PlainItem $Destination
    if ([IO.File]::Exists($Destination)) {
        if ((Get-Fingerprint $Source) -eq (Get-Fingerprint $Destination)) { return }
        [IO.File]::Replace($Source, $Destination, [NullString]::Value)
    } else {
        [IO.File]::Move($Source, $Destination)
    }
}

$locked = $false
try {
    if (-not $DryRun) {
        try {
            New-Item -Path $lock -ItemType Directory -ErrorAction Stop | Out-Null
            $locked = $true
        } catch {
            throw "Could not lock $BinDir. If a previous install was interrupted and no installer is running, remove $lock and retry. $($_.Exception.Message)"
        }
    }

    Assert-PlainItem $receipt
    Assert-PlainItem $binary
    Assert-PlainItem $runtime
    $fields = @()
    if (Test-Path -LiteralPath $receipt) {
        if (-not (Test-Path -LiteralPath $receipt -PathType Leaf)) { throw "Unrecognized install receipt: $receipt." }
        $fields = @(Get-Content -LiteralPath $receipt)
        if ($fields[0] -ne 'quoin-install-v1') { throw "Unrecognized install receipt: $receipt." }
    }
    if (Test-Path -LiteralPath $binary) {
        if (-not (Test-Path -LiteralPath $binary -PathType Leaf) -or (Get-Fingerprint $binary) -notin $fields) {
            throw "Refusing to replace or remove an unmanaged file: $binary."
        }
    }
    if (Test-Path -LiteralPath $runtime) {
        $marker = Join-Path $runtime '.managed'
        Assert-PlainItem $marker
        if (-not (Test-Path -LiteralPath $marker -PathType Leaf) -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne 'quoin-runtime-v1') {
            throw "Refusing to use unmanaged runtime directory: $runtime."
        }
    }

    if ($Uninstall) {
        if (-not $fields.Count -and -not (Test-Path -LiteralPath $runtime -PathType Container)) {
            throw "No managed Quoin installation in $BinDir."
        }
        Write-Host "Remove Quoin files:`n  $binary`n  $runtime`n  $receipt`nDocuments and browser drafts are kept."
        if ($DryRun) { return }
        if (-not $Yes) {
            if ([Console]::IsInputRedirected) { throw 'Pass -Yes to confirm without a terminal.' }
            if ((Read-Host 'Continue? [y/N]') -notin @('y', 'yes')) { return }
        }
        if (Test-Path -LiteralPath $binary) { [IO.File]::Delete($binary) }
        if (Test-Path -LiteralPath $runtime) { [IO.Directory]::Delete($runtime, $true) }
        [IO.File]::Delete($receipt)
        Write-Host 'Quoin uninstalled.'
        return
    }

    $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    if ($architecture -notin @('AMD64', 'ARM64')) { throw 'Quoin requires 64-bit Windows (x64 or ARM64 with x64 emulation).' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    if (-not $Archive) {
        if (-not $Version) {
            $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/bilal-houari/quoin/releases/latest' -Headers @{ 'User-Agent' = 'Quoin installer' }
            $Version = $release.tag_name
        }
        if ($Version -cnotmatch '^v[0-9][A-Za-z0-9._-]*$') { throw 'Expected a release tag such as v0.2.0.' }
        $base = "$repo/releases/download/$Version"
        $asset = 'quoin-windows-x86_64.zip'
        $sums = Join-Path $lock 'SHA256SUMS'
        Invoke-WebRequest -UseBasicParsing -Uri "$base/SHA256SUMS" -OutFile $sums
        $expected = @(Get-Content -LiteralPath $sums | ForEach-Object {
            if ($_ -cmatch '^([0-9a-f]{64})  quoin-windows-x86_64\.zip$') { $Matches[1] }
        })
        if ($expected.Count -ne 1) { throw "No unique checksum for $asset." }
        $Archive = Join-Path $lock $asset
        Get-VerifiedFile "$base/$asset" $Archive $expected[0]
    } else {
        $Archive = (Resolve-Path -LiteralPath $Archive).ProviderPath
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stagedBinary = Join-Path $lock 'quoin.exe'
    Copy-ZipExecutable $Archive 'quoin.exe' $stagedBinary

    $pandocDir = "pandoc-$pandocVersion"
    $typstDir = "typst-$typstVersion"
    $pandocAsset = "$pandocDir-windows-x86_64.zip"
    $typstAsset = 'typst-x86_64-pc-windows-msvc.zip'
    $pandocArchive = Join-Path $lock $pandocAsset
    $typstArchive = Join-Path $lock $typstAsset
    Write-Host "Downloading Pandoc $pandocVersion and Typst $typstVersion for Quoin…"
    Get-VerifiedFile "https://github.com/jgm/pandoc/releases/download/$pandocVersion/$pandocAsset" $pandocArchive 'a77c14078a5c4c6e396d5f5c03f4849eff4a858414bb9e69560bb35528cbf57a'
    Get-VerifiedFile "https://github.com/typst/typst/releases/download/v$typstVersion/$typstAsset" $typstArchive '51353994ac83218c3497052e89b2c432c53b9d4439cdc1b361e2ea4798ebfc13'
    $stagedPandoc = Join-Path $lock 'pandoc.exe'
    $stagedTypst = Join-Path $lock 'typst.exe'
    Copy-ZipExecutable $pandocArchive 'pandoc.exe' $stagedPandoc
    Copy-ZipExecutable $typstArchive 'typst.exe' $stagedTypst
    & $stagedPandoc --version | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The downloaded Pandoc could not run.' }
    & $stagedTypst --version | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The downloaded Typst could not run.' }

    if (-not (Test-Path -LiteralPath $runtime)) {
        $stagedRuntime = Join-Path $lock 'runtime'
        [void][IO.Directory]::CreateDirectory($stagedRuntime)
        [IO.File]::WriteAllText((Join-Path $stagedRuntime '.managed'), "quoin-runtime-v1`n")
        [IO.Directory]::Move($stagedRuntime, $runtime)
    }
    $pandocHome = Join-Path $runtime $pandocDir
    $typstHome = Join-Path $runtime $typstDir
    foreach ($toolDir in @($pandocHome, $typstHome)) {
        Assert-PlainItem $toolDir
        [void][IO.Directory]::CreateDirectory($toolDir)
    }
    Publish-File $stagedPandoc (Join-Path $pandocHome 'pandoc.exe')
    Publish-File $stagedTypst (Join-Path $typstHome 'typst.exe')

    $newReceipt = Join-Path $lock 'receipt'
    $lines = @('quoin-install-v1', (Get-Fingerprint $stagedBinary))
    # Keep the previous hash valid if the installer stops before the binary swap.
    if ([IO.File]::Exists($binary)) { $lines += Get-Fingerprint $binary }
    [IO.File]::WriteAllLines($newReceipt, $lines)
    Publish-File $newReceipt $receipt
    Publish-File $stagedBinary $binary
    Write-Host "Installed Quoin at $binary"
    if ($BinDir -notin ($env:Path -split ';')) { Write-Host "Add $BinDir to your user PATH for the short command, or use the full path." }
    Write-Host "Start the editor with & `"$binary`" server and open http://127.0.0.1:3232."
} finally {
    if ($locked) { [IO.Directory]::Delete($lock, $true) }
}
