param(
    [Parameter(Mandatory=$true)][string]$Destination,
    [Parameter(Mandatory=$true)][string]$ElectronZip
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$electron = (Resolve-Path -LiteralPath $ElectronZip).Path
$node = (Get-Command node.exe).Source
$npm = (Get-Command npm.cmd).Source
$manifest = Join-Path $PSScriptRoot 'baseline.json'

function Check($Path, $Expected) {
    if ((Get-FileHash -LiteralPath $Path).Hash.ToLowerInvariant() -cne $Expected) {
        throw "C07 SHA-256 mismatch: $Path"
    }
}

Check $manifest '8d335a6d3f734b01fdfc61d8ca2315c460e2ff60144e856c73497d989016e928'
$pin = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
Check $electron $pin.electronZipSha256
Check $node $pin.nodeSha256
if ((& $npm --version) -cne '11.11.0' -or $LASTEXITCODE -ne 0) { throw 'C07 requires npm 11.11.0' }
$parent = & git -C $root show -s --format=%P $pin.arms.issue7.commit
if ($LASTEXITCODE -ne 0 -or $parent -cne $pin.arms.before.commit) { throw 'C07 issue-7 parent mismatch' }
$stage = (New-Item -ItemType Directory -Path $Destination).FullName
$deps = (New-Item -ItemType Directory -Path "$stage-dependency-prep").FullName
foreach ($arm in 'before','issue7','composed') {
    $item = $pin.arms.$arm
    $tree = & git -C $root rev-parse "$($item.commit)^{tree}"
    if ($LASTEXITCODE -ne 0 -or $tree -cne $item.tree) { throw "C07 $arm tree mismatch" }
    & git -C $root -c core.autocrlf=true -c core.eol=crlf -c tar.umask=0002 archive --format=tar "--output=$stage\$arm.tar" $item.commit
    if ($LASTEXITCODE -ne 0) { throw "C07 $arm archive failed" }
    Check "$stage\$arm.tar" $item.archiveSha256
}
& tar.exe -xf "$stage\composed.tar" -C $deps package.json package-lock.json poc/wysiwyg/package.json poc/wysiwyg/package-lock.json
if ($LASTEXITCODE -ne 0) { throw 'C07 dependency manifest extraction failed' }
foreach ($prefix in $deps,"$deps\poc\wysiwyg") {
    & $npm ci --offline --ignore-scripts --no-audit --no-fund --prefix $prefix
    if ($LASTEXITCODE -ne 0) { throw "C07 locked npm cache is incomplete: $prefix" }
}
$digest = & $node "$PSScriptRoot\verify.cjs" tree $deps 'node_modules' 'poc/wysiwyg/node_modules'
if ($LASTEXITCODE -ne 0 -or $digest -cne $pin.dependencySha256) { throw "C07 dependency tree mismatch ($digest)" }
& tar.exe -cf "$stage\deps.tar" -C $deps node_modules poc/wysiwyg/node_modules
if ($LASTEXITCODE -ne 0) { throw 'C07 dependency archive failed' }
& $node -e "const fs=require('node:fs'); fs.writeFileSync(process.argv[2], require('node:zlib').gunzipSync(fs.readFileSync(process.argv[1])));" `
    "$PSScriptRoot\fixture.md.gz" "$stage\fixture.md"
if ($LASTEXITCODE -ne 0) { throw 'C07 fixture extraction failed' }
Check "$stage\fixture.md" $pin.fixture.sha256
Copy-Item -LiteralPath $electron -Destination "$stage\electron.zip"
Copy-Item -LiteralPath $node,"$PSScriptRoot\baseline.json","$PSScriptRoot\verify.cjs","$PSScriptRoot\replay.ps1",`
    "$root\poc\wysiwyg\heading-format.cjs" -Destination $stage
Write-Output "C07 inputs: $stage. Only Copy-In this directory, not $deps."
