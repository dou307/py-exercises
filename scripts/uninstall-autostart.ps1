$ErrorActionPreference = 'Stop'
$file = Join-Path ([Environment]::GetFolderPath('Startup')) 'py-exercises-8767.lnk'
if (Test-Path -LiteralPath $file) {
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
    if ($link.Description -ne 'py-exercises 8767') { throw 'Unknown startup shortcut.' }
    Remove-Item -LiteralPath $file
}
