$ErrorActionPreference = 'SilentlyContinue'
$port = if ($env:NKP_AGENT_PORT) { [int]$env:NKP_AGENT_PORT } else { 47891 }
$prefix = "http://127.0.0.1:$port/"

function Get-PhysicalAdapterInfo {
  $virtualRegex = 'virtual|vmware|vbox|hyper-v|vethernet|tailscale|wireguard|docker|wsl|loopback|bluetooth|zerotier|hamachi'
  $adapters = Get-NetIPConfiguration | Where-Object {
    $_.IPv4Address -and $_.NetAdapter -and $_.NetAdapter.Status -eq 'Up'
  }
  $chosen = $adapters | Where-Object { $_.InterfaceAlias -notmatch $virtualRegex } | Select-Object -First 1
  if (-not $chosen) {
    $chosen = $adapters | Select-Object -First 1
  }
  $ip = if ($chosen -and $chosen.IPv4Address) { ($chosen.IPv4Address | Select-Object -First 1).IPAddress } else { '' }
  $mac = if ($chosen -and $chosen.NetAdapter.MacAddress) { ($chosen.NetAdapter.MacAddress -replace ':', '-').ToUpper() } else { '' }
  return @{ ipAddress = $ip; macAddress = $mac }
}

function Get-DeviceJson {
  $hostname = $env:COMPUTERNAME
  if (-not $hostname) { $hostname = [System.Net.Dns]::GetHostName() }
  $dnsDomain = if ($env:USERDNSDOMAIN) { $env:USERDNSDOMAIN.Trim().ToLower() } else { '' }
  $fullName = if ($dnsDomain -and -not $hostname.ToLower().EndsWith(".$dnsDomain")) { "$hostname.$dnsDomain" } else { $hostname }
  $net = Get-PhysicalAdapterInfo
  $osCaption = (Get-CimInstance Win32_OperatingSystem).Caption
  $osName = if ($osCaption -match 'Windows 11') { 'Windows 11' } elseif ($osCaption -match 'Windows 10') { 'Windows 10' } else { 'Windows' }
  $arch = if ([Environment]::Is64BitOperatingSystem) { 'x64' } else { 'x86' }

  $payload = [ordered]@{
    available = $true
    hostname = $hostname
    domain = $dnsDomain
    computerName = $hostname
    fullComputerName = $fullName
    macAddress = $net.macAddress
    ipAddress = $net.ipAddress
    osName = $osName
    release = [Environment]::OSVersion.Version.ToString()
    arch = $arch
    source = 'local-agent-ps1'
  }
  return ($payload | ConvertTo-Json -Compress)
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "[NKP Device Agent PS] Listening on $($prefix)api/system-device-info"
Write-Host "[NKP Device Agent PS] Computer: $($env:COMPUTERNAME)"

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $req = $context.Request
  $res = $context.Response

  $origin = $req.Headers['Origin']
  if (-not $origin) { $origin = '*' }
  $res.Headers.Add('Access-Control-Allow-Origin', $origin)
  $res.Headers.Add('Vary', 'Origin')
  $res.Headers.Add('Access-Control-Allow-Methods', 'GET, OPTIONS')
  $res.Headers.Add('Access-Control-Allow-Headers', 'Content-Type')
  $res.Headers.Add('Access-Control-Allow-Private-Network', 'true')
  $res.Headers.Add('Cache-Control', 'no-store')

  if ($req.HttpMethod -eq 'OPTIONS') {
    $res.StatusCode = 204
    $res.Close()
    continue
  }

  $path = $req.Url.AbsolutePath
  if ($path -eq '/api/system-device-info' -or $path -eq '/device-info' -or $path -eq '/health') {
    $json = Get-DeviceJson
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $res.ContentType = 'application/json; charset=utf-8'
    $res.StatusCode = 200
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  } else {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"error":"Not found"}')
    $res.ContentType = 'application/json; charset=utf-8'
    $res.StatusCode = 404
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  }
}
