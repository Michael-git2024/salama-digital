param([int]$Port = 3129, [string]$Db = './.tmp-qaB/salama.db')
# Kill every stray project server, then start exactly one on $Port.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
Where-Object { $_.CommandLine -like '*src/server.js*' } |
ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 500
$env:PORT = "$Port"
$env:DB_PATH = $Db
$env:JWT_SECRET = 'qa-only-jwt-secret-qa-only-jwt-secret-123'
$env:MFA_ENC_KEY = 'abababababababababababababababababababababababababababababababab'
$env:MFA_REQUIRED_ROLES = 'data_manager_analyst'
$env:COOKIE_SECURE = 'false'
Start-Process -FilePath node -ArgumentList 'src/server.js' -WindowStyle Hidden
Start-Sleep -Seconds 3
$c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($c) { "listening pid " + $c.OwningProcess } else { "NOT LISTENING" }
