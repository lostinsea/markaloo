param(
 [int[]]$Zooms=@(140,100),
 [int[]]$Dwells=@(1,5,10,20,30,60),
 [int[]]$RepeatDwells=@(30,60),
 [int]$Repeats=3,
 [string[]]$Cases=@('os-r11-modified','os-r12'),
 [ValidateSet('away','focused')][string]$Mode='away',
 [int]$Notes=1,
 [string]$Out='C:\qa\human-matrix',
 [string]$Root='C:\qa'
)
$ErrorActionPreference='Continue'
New-Item -ItemType Directory -Force $Out | Out-Null
$failed=0
foreach($zoom in $Zooms) {
 foreach($case in $Cases) {
  foreach($dwell in $Dwells) {
   $count=if($RepeatDwells -contains $dwell){$Repeats}else{1}
   for($i=1;$i -le $count;$i++){
    $id="$zoom-$case-$Mode-notes$Notes-$dwell-$i"
    $dest=Join-Path $Out $id
    if(Test-Path (Join-Path $dest 'native-report.json')){continue}
    $env:NATIVE_REPORT_FIXTURE="$Root\canonical"
    $env:NATIVE_REPORT_MODIFIED="$Root\user-modified-526386.md"
    $env:NATIVE_REPORT_ZOOM="$zoom"
    $env:NATIVE_REPORT_CASE=$case
    $env:NATIVE_REPORT_DWELL="$dwell"
    $env:NATIVE_REPORT_SAMPLES='1'
    $env:NATIVE_REPORT_SAMPLE_MODE='single'
    $env:NATIVE_REPORT_PACING_MODE=$Mode
    $env:NATIVE_REPORT_NOTES="$Notes"
    $env:NATIVE_REPORT_OUT=$dest
    $env:NATIVE_REPORT_SUITE='candidate'
    $env:NATIVE_REPORT_MATRIX='0'
    $env:NATIVE_REPORT_OS_EXE="$Root\human-input.exe"
    if($case -like '*r11*') {
     $env:NATIVE_REPORT_EXE="$Root\patched\Markaloo Visual Preview.exe"
     $env:NATIVE_REPORT_REVISION='96e9c64f22b00ccdb36f5908008ab13230aa031e'
     $env:NATIVE_REPORT_PATCHED='1'
    } else {
     $env:NATIVE_REPORT_EXE="$Root\installed\Markaloo Visual Preview.exe"
     $env:NATIVE_REPORT_REVISION='826f3dc006201a739a443961b3b1f8b8fb4f3c16'
     $env:NATIVE_REPORT_PATCHED='0'
    }
    & "$Root\node\node.exe" "$Root\native-report.cjs" 1> "$dest.log" 2>&1
    $code=$LASTEXITCODE
    Add-Content (Join-Path $Out 'matrix-status.log') "$id $code"
    if(Test-Path 'C:\sbx\out\files'){
     $shared=Join-Path 'C:\sbx\out\files' 'human-matrix'
     New-Item -ItemType Directory -Force $shared | Out-Null
     $prefix=Split-Path $Out -Leaf
     if(Test-Path (Join-Path $dest 'native-report.json')){
      Copy-Item (Join-Path $dest 'native-report.json') (Join-Path $shared "$prefix-$id.json") -Force
     }
     if(Test-Path "$dest.log"){Copy-Item "$dest.log" (Join-Path $shared "$prefix-$id.log") -Force}
    }
    if($code -ne 0){$failed++}
   }
  }
 }
}
if($failed){exit 1}
