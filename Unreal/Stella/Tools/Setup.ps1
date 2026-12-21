param(
    [string]$UE = 'C:\Program Files\Epic Games\UE_5.8',
    [string]$FbxFolder,
    [string]$RiggedFbx,
    [string]$CharmFbxFolder,
    [switch]$CatalogueOnly
)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..\Stella.uproject')).Path
$editor = Join-Path $UE 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
$build = Join-Path $UE 'Engine\Build\BatchFiles\Build.bat'
if (!(Test-Path $editor) -or !(Test-Path $build)) { throw 'Supply the installed UE 5.8 root with -UE' }
& $build StellaEditor Win64 Development "-Project=$project" -WaitMutex
if ($LASTEXITCODE -ne 0) { throw "Editor build failed ($LASTEXITCODE)" }
function Invoke-StellaEditor([string[]]$Options) {
    & $editor $project @Options -unattended -nosplash -stdout -FullStdOutLogOutput
    if ($LASTEXITCODE -ne 0) { throw "Stella setup failed ($LASTEXITCODE) at $Options" }
}
Invoke-StellaEditor @('-run=StellaSetup','-CatalogueOnly')
Invoke-StellaEditor @('-run=pythonscript',"-script=$PSScriptRoot\materials.py")
if ($RiggedFbx) {
    $env:STELLA_RIGGED_FBX = (Resolve-Path $RiggedFbx).Path
    Invoke-StellaEditor @('-run=pythonscript',"-script=$PSScriptRoot\import_base_rig.py")
}
if ($CharmFbxFolder) {
    $env:STELLA_CHARM_FBX = (Resolve-Path $CharmFbxFolder).Path
    Invoke-StellaEditor @('-run=pythonscript',"-script=$PSScriptRoot\import_charms.py")
}
if ($CatalogueOnly) { return }
if ($FbxFolder) {
    $env:STELLA_FBX = (Resolve-Path $FbxFolder).Path
    Invoke-StellaEditor @('-run=pythonscript',"-script=$PSScriptRoot\import_meshes.py")
}
Invoke-StellaEditor @('-run=StellaSetup')
