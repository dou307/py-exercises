$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'start.ps1'
$hostPath = (Get-Process -Id $PID).Path
$file = Join-Path ([Environment]::GetFolderPath('Startup')) 'py-exercises-8767.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
if ((Test-Path -LiteralPath $file) -and $link.Description -ne 'py-exercises 8767') { throw 'Existing shortcut belongs to another application.' }
$link.TargetPath = $hostPath
$link.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $script + '"'
$link.WorkingDirectory = Split-Path -Parent $PSScriptRoot
$link.Description = 'py-exercises 8767'
$link.Save()
Write-Output $file
