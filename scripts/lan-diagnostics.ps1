param(
    [int]$ApiPort = 8000,
    [int]$WebPort = 4173
)

$ErrorActionPreference = "Stop"
Write-Host "`n=== AYUSETHU Mobile LAN & Connectivity Diagnostics ===" -ForegroundColor Cyan

# 1. Discover non-loopback LAN IPv4
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
    Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $lanIp) { $lanIp = "127.0.0.1" }
$apiBase = "http://$($lanIp):$ApiPort"
$webBase = "http://$($lanIp):$WebPort"
Write-Host "Detected LAN IPv4 : $lanIp"
Write-Host "API Target        : $apiBase"
Write-Host "Web Target        : $webBase"

# 2. Backend /health
try {
    $health = Invoke-RestMethod -Uri "$apiBase/health" -TimeoutSec 5
    Write-Host "[PASS] Backend /health -> app=$($health.app) env=$($health.env) bind=$($health.host):$($health.port)" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Backend /health unreachable at $apiBase : $_" -ForegroundColor Red
    exit 1
}

# 3. Network info endpoint
try {
    $netInfo = Invoke-RestMethod -Uri "$apiBase/api/v1/system/network-info" -TimeoutSec 5
    Write-Host "[PASS] /api/v1/system/network-info -> lanIps=$($netInfo.lanIps -join ', ') lanCors=$($netInfo.lanCorsEnabled)" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] /api/v1/system/network-info failed: $_" -ForegroundColor Red
}

# 4. CORS preflight from LAN web origin
try {
    $preflight = Invoke-WebRequest -Method Options -Uri "$apiBase/api/v1/system/network-info" -Headers @{
        Origin = $webBase
        "Access-Control-Request-Method" = "GET"
    } -UseBasicParsing -TimeoutSec 5
    $allowOrigin = $preflight.Headers["Access-Control-Allow-Origin"]
    Write-Host "[PASS] CORS preflight ($webBase) -> Allow-Origin=$allowOrigin" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] CORS preflight failed for origin $webBase : $_" -ForegroundColor Red
}

# 5. Frontend reachability
try {
    $webRes = Invoke-WebRequest -Uri $webBase -UseBasicParsing -TimeoutSec 5
    Write-Host "[PASS] Frontend HTTP $($webRes.StatusCode) reachable at $webBase" -ForegroundColor Green
} catch {
    Write-Host "[WARN] Frontend not reachable at $webBase (is Vite running with --host 0.0.0.0 --port $WebPort?): $_" -ForegroundColor Yellow
}

# 6. WebSocket handshake check (authenticated signup -> WS connect)
try {
    $email = "diag_$([guid]::NewGuid().ToString('N').Substring(0,8))@ayusethu.example.org"
    $signupBody = @{
        full_name = "LAN Diagnostic User"
        email = $email
        password = "DiagPassword!2026"
        requested_role = "patient"
        accept_terms = $true
        accept_privacy = $true
        ai_consent = $false
    } | ConvertTo-Json
    $auth = Invoke-RestMethod -Method Post -Uri "$apiBase/api/v1/auth/signup" -ContentType "application/json" -Body $signupBody -TimeoutSec 5
    $token = $auth.accessToken
    $hdrs = @{ Authorization = "Bearer $token" }

    # QR Pair route
    $pairBody = @{ target_module = "woundlens"; ttl_seconds = 120 } | ConvertTo-Json
    $pair = Invoke-RestMethod -Method Post -Uri "$apiBase/api/v1/camera/pair" -Headers $hdrs -ContentType "application/json" -Body $pairBody -TimeoutSec 5
    Write-Host "[PASS] Camera QR Pair route -> token=$($pair.token.Substring(0,8))... status=$($pair.status)" -ForegroundColor Green

    # Upload route (/api/v1/records/upload) using curl.exe for Windows PowerShell 5.1 compatibility
    $tmpFile = [System.IO.Path]::GetTempFileName() + ".png"
    $pngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    [System.IO.File]::WriteAllBytes($tmpFile, [Convert]::FromBase64String($pngB64))
    $upJson = & curl.exe -sS -X POST "$apiBase/api/v1/records/upload" -H "Authorization: Bearer $token" -F "title=LAN Diagnostic Note" -F "category=report" -F "folder=Hospital visits" -F "file=@$tmpFile;type=image/png"
    Remove-Item $tmpFile -ErrorAction SilentlyContinue
    $up = $upJson | ConvertFrom-Json
    Write-Host "[PASS] Upload route (/api/v1/records/upload) -> id=$($up.id) sha256=$($up.sha256.Substring(0,12))..." -ForegroundColor Green

    # WebSocket handshake test
    $ws = [System.Net.WebSockets.ClientWebSocket]::new()
    $wsUri = [Uri]"ws://$($lanIp):$ApiPort/ws/carelink/diag-room?token=$token"
    $cts = [System.Threading.CancellationTokenSource]::new(5000)
    $null = $ws.ConnectAsync($wsUri, $cts.Token).GetAwaiter().GetResult()
    Write-Host "[PASS] WebSocket handshake (/ws/carelink/diag-room) -> state=$($ws.State)" -ForegroundColor Green
    $null = $ws.CloseOutputAsync([System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure, "diag done", $cts.Token).GetAwaiter().GetResult()
    $ws.Dispose()
} catch {
    Write-Host "[FAIL] Auth / QR / Upload / WebSocket check failed: $_" -ForegroundColor Red
}

Write-Host "`nDiagnostics finished." -ForegroundColor Cyan
