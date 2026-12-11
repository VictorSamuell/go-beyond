$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$stateFile = Join-Path $projectRoot '.runtime\launcher.json'
if (-not (Test-Path -LiteralPath $stateFile)) { Write-Output 'O Go Beyond nao esta iniciado por este lancador.'; exit 0 }
$state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
if ($state.root -ne $projectRoot) { throw 'Pasta do lancador nao confere.' }
$launcherProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$state.pid)"
if ($null -eq $launcherProcess) { Write-Output 'O aplicativo ja foi encerrado.'; exit 0 }
if ($launcherProcess.Name -ne 'node.exe' -or $launcherProcess.CommandLine -notmatch 'start-local\.mjs') { throw 'O processo encontrado nao pertence ao lancador.' }
$difference = [math]::Abs((([datetime]$state.startedAt).ToUniversalTime() - $launcherProcess.CreationDate.ToUniversalTime()).TotalSeconds)
if ($difference -gt 60) { throw 'Registro antigo; nao vou encerrar um processo diferente.' }
Stop-Process -Id ([int]$state.pid)
Write-Output 'Go Beyond encerrado. Os leitores locais encerram junto com o aplicativo.'
exit 0
