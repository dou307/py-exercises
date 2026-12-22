param([string]$NotesDir = '', [switch]$Rebuild)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if ($Rebuild -or -not (Test-Path -LiteralPath (Join-Path $root 'data\questions.json'))) {
    & $python -X utf8 -m compileall -q $PSScriptRoot
    if ($LASTEXITCODE -ne 0) { throw 'Syntax check failed' }
    & $python -X utf8 (Join-Path $PSScriptRoot 'build_dataset.py')
    if ($LASTEXITCODE -ne 0) { throw 'Dataset build failed' }
}
$serveArgs = @('-X','utf8',(Join-Path $PSScriptRoot 'serve.py'))
if ($NotesDir) { $serveArgs += @('--notes-dir', $NotesDir) }
& $python @serveArgs
exit $LASTEXITCODE
