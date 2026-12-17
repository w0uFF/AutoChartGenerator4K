$ErrorActionPreference = 'Stop'
$appId = '1583217492950646857'
$uri = "https://discord.com/api/v10/applications/$appId/commands"
$secure = Read-Host "Discord bot token for WuffBeat.org (stays local; do not send it to anyone)" -AsSecureString
if ($secure.Length -eq 0) { throw 'No token entered.' }
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $command = @{
    name = 'Invite to WuffBeat'
    name_localizations = @{ fr = 'Inviter sur WuffBeat' }
    type = 2
    integration_types = @(1)
    contexts = @(2)
  } | ConvertTo-Json -Compress -Depth 6
  $result = Invoke-RestMethod -Uri $uri -Method Post -Headers @{ Authorization = "Bot $plain" } -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($command))
  if ($result.application_id -ne $appId -or $result.name -ne 'Invite to WuffBeat' -or $result.type -ne 2) { throw 'Unexpected command registration response.' }
  Write-Host "Discord user action registered for WuffBeat.org. Command ID: $($result.id)"
} finally {
  $plain = $null
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  $secure.Dispose()
}
