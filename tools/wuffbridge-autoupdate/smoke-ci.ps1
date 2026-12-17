param([Parameter(Mandatory)][string]$Bootstrap,[Parameter(Mandatory)][string]$Manifest)
$ErrorActionPreference = 'Stop'
$Bootstrap = (Resolve-Path -LiteralPath $Bootstrap).Path
$expected = (Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json).sha256
$before = (Get-FileHash -LiteralPath $Bootstrap -Algorithm SHA256).Hash
if ($expected -notmatch '^[0-9a-f]{64}$' -or $before -eq $expected) { throw 'invalid fixture metadata' }

function Await([scriptblock]$Predicate,[int]$Seconds,[string]$Label) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  do { if (& $Predicate) { return }; Start-Sleep -Milliseconds 120 } while ($clock.Elapsed.TotalSeconds -lt $Seconds)
  throw "Timed out: $Label"
}
function Listener([string]$Target) {
  $socket = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 18937 -State Listen -ErrorAction SilentlyContinue
  foreach ($sock in $socket) { $pr = Get-Process -Id $sock.OwningProcess -ErrorAction SilentlyContinue; if ($pr -and $pr.Path -eq $Target) { return $pr } }
  return $null
}
function CurrentHash([string]$Target) { try { (Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash } catch { '' } }
foreach ($failure in @($false,$true)) {
  $root = Join-Path $env:USERPROFILE ("WuffBridgeSmoke-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $root | Out-Null
  $target = Join-Path $root 'WuffBeat-Local-Bridge.exe'
  $attempt = Join-Path $root 'PulseFour\YouTubeImport\UpdateState\attempt-982'
  Copy-Item -LiteralPath $Bootstrap -Destination $target
  $savedLocalAppData = $env:LOCALAPPDATA
  try {
    $env:LOCALAPPDATA = $root; $env:WUFF_SMOKE_CI = '1'; $env:WUFF_SMOKE_FORCE_FAIL = if ($failure) { '1' } else { '0' }
    $old = Start-Process -FilePath $target -WorkingDirectory $root -PassThru
    Await { $pr = Listener $target; $pr -and $pr.Id -eq $old.Id } 20 'initial 981 listener'
    Await { (CurrentHash $target) -eq $expected } 55 'verified replacement bytes'
    Await { Test-Path -LiteralPath $attempt -PathType Leaf } 5 'durable attempt marker'
    $want = if ($failure) { $before } else { $expected }
    Await { $pr = Listener $target; $pr -and $pr.Id -ne $old.Id -and (CurrentHash $target) -eq $want } 60 'automatic relaunch or rollback'
    $live = (Listener $target).Id
    if ($failure) {
      $clock = [Diagnostics.Stopwatch]::StartNew()
      while ($clock.Elapsed.TotalSeconds -lt 22) {
       $pr = Listener $target
       if (!$pr -or $pr.Id -ne $live -or (CurrentHash $target) -ne $before) { throw 'same signed bad build retried after rollback' }
       Start-Sleep -Milliseconds 500
      }
      Write-Host 'PASS: signed replacement attempted, old bytes/PID restored, bad build quarantined'
    } else {
      Await { !(Get-ChildItem -LiteralPath $root -Force -Filter '.wuffbridge-update-*') } 20 'old backup/helper cleanup'
      Write-Host 'PASS: signed replacement, 982 relaunched with new PID, old backup/helper removed'
    }
  } finally {
    $env:LOCALAPPDATA = $savedLocalAppData
    Remove-Item Env:WUFF_SMOKE_CI,Env:WUFF_SMOKE_FORCE_FAIL -ErrorAction SilentlyContinue
    Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($root + '\',[StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
  }
}
