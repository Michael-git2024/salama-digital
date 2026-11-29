param([int]$Port = 3125, [string]$Db = './.tmp-qa7/salama.db')
$env:PORT = "$Port"
$env:DB_PATH = $Db
$env:JWT_SECRET = 'qa-only-jwt-secret-qa-only-jwt-secret-123'
$env:MFA_ENC_KEY = 'abababababababababababababababababababababababababababababababab'
$env:MFA_REQUIRED_ROLES = 'data_manager_analyst'
$env:COOKIE_SECURE = 'false'
Start-Process -FilePath node -ArgumentList 'src/server.js' -WindowStyle Hidden
Start-Sleep -Seconds 3
Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object { "listening pid " + $_.OwningProcess }
