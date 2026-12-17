param(
    [Parameter(Mandatory=$true)][guid]$SandboxId,
    [Parameter(Mandatory=$true)][guid]$SandboxEpoch
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location -LiteralPath $PSScriptRoot

function Sha($Path) {
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Check($Path, $Expected) {
    if ((Sha $Path) -cne $Expected) { throw "C07 SHA-256 mismatch: $Path" }
}
function CheckDriver($Path) {
    $bytes = [Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($Path).Replace("`r`n", "`n"))
    $actual = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace('-', '').ToLowerInvariant()
    if ($actual -cne $pin.driverSha256) { throw "C07 driver SHA-256 mismatch: $Path" }
}
function Unpack($Archive, $Destination) {
    & tar.exe -xf $Archive -C $Destination
    if ($LASTEXITCODE -ne 0) { throw "C07 extraction failed: $Archive" }
}
function WriteJson($Path, $Value) {
    [IO.File]::WriteAllText($Path, ($Value | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
}
function AssertIdleOffline {
    if ($env:USERNAME -ne 'WDAGUtilityAccount' -or @(Get-NetAdapter).Count -ne 0) {
        throw 'C07 requires Windows Sandbox with networking disabled (no network adapters).'
    }
    if (Get-Process electron,Markaloo -ErrorAction SilentlyContinue) {
        throw 'C07 requires an exclusive idle guest; refusing to run alongside another app.'
    }
}
function Video {
    $adapters = @(Get-CimInstance Win32_VideoController)
    $active = @($adapters | Where-Object { $_.CurrentHorizontalResolution -and $_.CurrentVerticalResolution })
    $virtualGpu = @($adapters | Where-Object { $_.PNPDeviceID -like 'PCI\VEN_1414&DEV_008E*' }).Count -gt 0
    if (-not $virtualGpu -or $active.Count -ne 1 -or $active[0].CurrentRefreshRate -lt 60) {
        throw 'C07 requires a Sandbox vGPU and one reported active Windows display at 60 Hz or higher.'
    }
    [ordered]@{
        adapters = @($adapters | Select-Object -ExpandProperty Name | Sort-Object)
        virtualGpu = $virtualGpu
        width = $active[0].CurrentHorizontalResolution
        height = $active[0].CurrentVerticalResolution
        refreshHz = $active[0].CurrentRefreshRate
    }
}

AssertIdleOffline
$manifestPath = Join-Path $PSScriptRoot 'baseline.json'
$pin = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$manifestSha256 = Sha $manifestPath
$id = [guid]::NewGuid().ToString('N')
$work = Join-Path $PSScriptRoot "run-$id"
$out = Join-Path $work 'receipt'
$dist = Join-Path $work 'electron'
$depRoot = Join-Path $work 'dependencies'
$verifier = Join-Path $PSScriptRoot 'verify.cjs'
$driver = Join-Path $PSScriptRoot 'heading-format.cjs'
$node = Join-Path $PSScriptRoot 'node.exe'
$exe = Join-Path $dist 'electron.exe'
$fixture = Join-Path $PSScriptRoot 'fixture.md'
Check $node $pin.nodeSha256
Check 'electron.zip' $pin.electronZipSha256
Check $PSCommandPath $pin.replaySha256
CheckDriver $driver
Check $verifier $pin.verifierSha256
Check $fixture $pin.fixture.sha256
if ((Get-Item -LiteralPath $fixture).Length -ne $pin.fixture.bytes) { throw 'C07 fixture length mismatch' }
New-Item -ItemType Directory -Path $work,$out,$dist,$depRoot | Out-Null
Write-Output "C07 result directory: $out"
Unpack 'electron.zip' $dist
Unpack (Join-Path $PSScriptRoot 'deps.tar') $depRoot
$deps = & $node $verifier tree $depRoot 'node_modules' 'poc/wysiwyg/node_modules'
if ($LASTEXITCODE -ne 0 -or $deps -cne $pin.dependencySha256) { throw "C07 staged dependency tree differs ($deps)" }

$arms = @{}
$guest = @{
    sandboxId = $SandboxId.ToString()
    epoch = $SandboxEpoch.ToString()
    computer = $env:COMPUTERNAME
    os = [Environment]::OSVersion.Version.ToString()
    ubr = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').UBR
    cpu = (Get-ItemProperty 'HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor\0').ProcessorNameString.Trim()
    logicalProcessors = [Environment]::ProcessorCount
    networkAdapters = @(Get-NetAdapter).Count
    video = Video
}
$videoPin = $guest.video | ConvertTo-Json -Compress
$shared = Join-Path $work 'composed'
foreach ($arm in 'before','issue7','composed') {
    $archive = Join-Path $PSScriptRoot "$arm.tar"
    Check $archive $pin.arms.$arm.archiveSha256
    $root = Join-Path $work $arm
    New-Item -ItemType Directory -Path $root | Out-Null
    Unpack $archive $root
}
$check = Join-Path $shared 'poc\wysiwyg\markaloo-check.cjs'
Check $check $pin.checkSha256

Remove-Item Env:ELECTRON_RUN_AS_NODE,Env:NODE_OPTIONS,Env:NODE_PATH -ErrorAction SilentlyContinue
foreach ($arm in 'before','issue7','composed') {
    AssertIdleOffline
    if (((Video) | ConvertTo-Json -Compress) -cne $videoPin) { throw "C07 guest display changed before $arm" }
    $root = Join-Path $work $arm
    $armPin = $pin.arms.$arm
    $probeDir = Join-Path $root 'poc\wysiwyg'
    Check "$root\package.json" $armPin.packageSha256
    Check "$root\package-lock.json" $pin.lockSha256
    Check "$probeDir\package-lock.json" $pin.visualLockSha256
    foreach ($asset in $pin.assets.PSObject.Properties) {
        Check (Join-Path $root "assets\$($asset.Name)") $asset.Value
    }
    foreach ($rel in 'node_modules','poc\wysiwyg\node_modules') {
        & robocopy.exe (Join-Path $depRoot $rel) (Join-Path $root $rel) /E /NFL /NDL /NJH /NJS /NP > $null
        if ($LASTEXITCODE -ge 8) { throw "C07 dependency copy failed: $arm $rel" }
    }
    $deps = & $node $verifier tree $root 'node_modules' 'poc/wysiwyg/node_modules'
    if ($LASTEXITCODE -ne 0 -or $deps -cne $pin.dependencySha256) { throw "C07 dependencies differ: $arm" }
    & $node "$root\scripts\vendor-libs.js" > "$out\$arm-vendor.log"
    if ($LASTEXITCODE -ne 0) { throw "C07 vendoring failed: $arm" }
    $vendored = & $node $verifier tree $root 'fonts' 'libs'
    if ($LASTEXITCODE -ne 0 -or $vendored -cne $pin.vendoredSha256) { throw "C07 vendored resources differ: $arm ($vendored)" }
    if ($arm -ne 'composed') { Copy-Item -LiteralPath $check -Destination $probeDir -Force }
    Copy-Item -LiteralPath $driver -Destination $probeDir -Force
    Check "$probeDir\markaloo-check.cjs" $pin.checkSha256
    CheckDriver "$probeDir\heading-format.cjs"
    $identity = @{
        commit = $armPin.commit
        tree = $armPin.tree
        archiveSha256 = Sha (Join-Path $PSScriptRoot "$arm.tar")
        packageSha256 = Sha "$root\package.json"
        dependencySha256 = $deps
        vendoredSha256 = $vendored
        electronZipSha256 = $pin.electronZipSha256
        nodeSha256 = $pin.nodeSha256
        driverSha256 = $pin.driverSha256
        checkSha256 = $pin.checkSha256
    }
    $env:MARKALOO_C07_CONTEXT = Join-Path $work "$arm-context.json"
    WriteJson $env:MARKALOO_C07_CONTEXT @{
        arm = $arm; runId = $id; manifestSha256 = $manifestSha256
        executable = $exe; root = $root; identity = $identity
        config = $pin.config; cases = $pin.cases; inputs = $pin.inputs
    }
    $env:MARKALOO_VISUAL_MANUAL_STRESS = $fixture
    $env:MARKALOO_HEADING_TIMINGS = Join-Path $out "$arm.json"
    $mode = if ($arm -eq 'before') { '--heading-format-baseline' } else { '--heading-format-stress' }
    $process = Start-Process -FilePath $exe -WorkingDirectory $root -Wait -PassThru `
        -ArgumentList '--force-device-scale-factor=1', '.\poc\wysiwyg\markaloo-check.cjs', $mode `
        -RedirectStandardOutput "$out\$arm.log" -RedirectStandardError "$out\$arm-error.log"
    if ($process.ExitCode -ne 0) { throw "C07 $arm failed ($($process.ExitCode)); see $out\$arm-error.log" }
    AssertIdleOffline
    $video = Video
    if (($video | ConvertTo-Json -Compress) -cne $videoPin) { throw "C07 guest display changed during $arm" }
    Check $fixture $pin.fixture.sha256
    $arms[$arm] = @{
        exitCode = $process.ExitCode; reportSha256 = Sha $env:MARKALOO_HEADING_TIMINGS
        vendoredSha256 = $vendored; video = $video
    }
}
WriteJson "$out\receipt.json" @{
    manifestSha256 = $manifestSha256; runId = $id; guest = $guest; arms = $arms
}
& $node $verifier verify $manifestPath $out
if ($LASTEXITCODE -ne 0) { throw 'C07 receipt or paired speedup gate failed' }
