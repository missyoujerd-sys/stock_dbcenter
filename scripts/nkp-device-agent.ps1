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

function Clean-Wmi([string]$v) {
  $v = ($v -replace '\s+', ' ').Trim()
  if (-not $v) { return '' }
  if ($v -match '^(to be filled.*|system (manufacturer|product name|serial number|version)|default string|o\.?e\.?m\.?.*|not applicable|not specified|none|n/a|unknown|base board.*|chassis.*|0+|123456789|x+)$') { return '' }
  return $v
}

function Short-Brand([string]$m) {
  $m = Clean-Wmi $m
  if (-not $m) { return '' }
  switch -Regex ($m) {
    '^dell' { return 'Dell' }
    '^(hewlett|hp\b)' { return 'HP' }
    '^lenovo' { return 'Lenovo' }
    '^asus' { return 'ASUS' }
    '^acer' { return 'Acer' }
    '^(micro-star|msi)' { return 'MSI' }
    '^gigabyte' { return 'GIGABYTE' }
    '^asrock' { return 'ASRock' }
    '^microsoft' { return 'Microsoft' }
  }
  return ($m -replace '\b(inc\.?|corp(oration)?\.?|co\.?,? ?ltd\.?|computer|technology)\b', '').Trim(' ', ',', '.')
}

function Get-HardwareInfo {
  $cs = Get-CimInstance Win32_ComputerSystem
  $csp = Get-CimInstance Win32_ComputerSystemProduct
  $bb = Get-CimInstance Win32_BaseBoard
  $bios = Get-CimInstance Win32_BIOS
  $os = Get-CimInstance Win32_OperatingSystem
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  $disp = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').DisplayVersion

  $manufacturer = Short-Brand $cs.Manufacturer
  $model = if ($cs.Manufacturer -match 'lenovo' -and (Clean-Wmi $csp.Version)) { Clean-Wmi $csp.Version } else { Clean-Wmi $cs.Model }
  $modelSource = 'system'
  if (-not $manufacturer -or -not $model) {
    $bbBrand = Short-Brand $bb.Manufacturer
    if ($bbBrand) { $manufacturer = $bbBrand }
    $bbModel = Clean-Wmi $bb.Product
    if ($bbModel) { $model = "$bbModel (Custom PC)" }
    $modelSource = 'baseboard'
  }
  if ($model -and $manufacturer -and $model.ToLower().StartsWith($manufacturer.ToLower())) {
    $model = $model.Substring($manufacturer.Length).Trim()
  }
  $build = [int]$os.BuildNumber
  $caption = ($os.Caption -replace '^Microsoft\s+', '').Trim()
  if ($build -ge 22000) { $caption = $caption -replace 'Windows 10', 'Windows 11' }
  $serial = Clean-Wmi $bios.SerialNumber
  if (-not $serial) { $serial = Clean-Wmi $bb.SerialNumber }

  return [ordered]@{
    manufacturer = $manufacturer
    model = $model
    modelSource = $modelSource
    hardwareName = (@($manufacturer, $model) | Where-Object { $_ }) -join ' '
    serialNumber = $serial
    uuid = Clean-Wmi $csp.UUID
    isLaptop = ([int]$cs.PCSystemType -eq 2)
    cpu = ($cpu.Name -replace '\s+', ' ').Trim()
    ramGB = [math]::Round($cs.TotalPhysicalMemory / 1GB)
    osCaption = $caption
    osBuild = $build
    osFull = (@($caption, $disp, "(Build $build)") | Where-Object { $_ }) -join ' '
  }
}

$script:HardwareInfo = Get-HardwareInfo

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
  }
  foreach ($k in $script:HardwareInfo.Keys) { $payload[$k] = $script:HardwareInfo[$k] }
  $payload['source'] = 'local-agent-ps1'
  return ($payload | ConvertTo-Json -Compress)
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "[NKP Device Agent PS] Listening on $($prefix)api/system-device-info"
Write-Host "[NKP Device Agent PS] Computer: $($env:COMPUTERNAME)"
Write-Host "[NKP Device Agent PS] Hardware: $($script:HardwareInfo.hardwareName) | S/N $($script:HardwareInfo.serialNumber)"
Write-Host "[NKP Device Agent PS] OS      : $($script:HardwareInfo.osFull)"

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
