$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$localDir = Join-Path $project '.local'
$dataDir = Join-Path $localDir 'postgres'
$envFile = Join-Path $project '.env.local'
New-Item -ItemType Directory -Path $localDir -Force | Out-Null
function New-Secret([int]$length) {
  $bytes = New-Object byte[] $length
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  return ([BitConverter]::ToString($bytes)).Replace('-', '')
}
if (!(Test-Path $envFile)) {
  $appPassword = New-Secret 24
  $ownerPassword = New-Secret 24
  $secret = New-Secret 48
  $adminPassword = New-Secret 16
  @("DATABASE_URL=postgresql://b2b_app:$appPassword@127.0.0.1:55432/b2b_solution", "PAYLOAD_SECRET=$secret", 'NEXT_PUBLIC_SERVER_URL=http://127.0.0.1:3000', 'TEMPLATE_MODE=true', 'ENABLE_CUSTOMIZER=true', 'PAYLOAD_DB_PUSH=false', 'ADMIN_EMAIL=admin@local.test', "ADMIN_PASSWORD=$adminPassword", 'MEDIA_DIR=./media') | Set-Content -LiteralPath $envFile -Encoding utf8
  $ownerPassword | Set-Content -LiteralPath (Join-Path $localDir 'owner-password') -NoNewline
}
if (!(Test-Path (Join-Path $dataDir 'PG_VERSION'))) {
  $passwordFile = Join-Path $localDir 'owner-password'
  & "$pgBin\initdb.exe" -D $dataDir -U b2b_owner --encoding=UTF8 --locale=C --auth=scram-sha-256 "--pwfile=$passwordFile" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Database initialization failed' }
}
& "$pgBin\pg_ctl.exe" -D $dataDir status *> $null
if ($LASTEXITCODE -ne 0) {
  $pgProcess = Start-Process -FilePath "$pgBin\pg_ctl.exe" -ArgumentList @('-D', ('"' + $dataDir + '"'), '-l', ('"' + (Join-Path $localDir 'postgres.log') + '"'), '-o', '"-p 55432 -h 127.0.0.1"', '-w', 'start') -WindowStyle Hidden -PassThru
  $pgProcess.WaitForExit()
  if ($pgProcess.ExitCode -ne 0) { throw 'Database start failed; inspect .local/postgres.log' }
}
$env:PGPASSWORD = Get-Content -LiteralPath (Join-Path $localDir 'owner-password') -Raw
$exists = & "$pgBin\psql.exe" -h 127.0.0.1 -p 55432 -U b2b_owner -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='b2b_solution'"
if ($exists -ne '1') {
  $dbLine = Get-Content -LiteralPath $envFile | Where-Object { $_ -like 'DATABASE_URL=*' }
  $dbUri = [Uri]($dbLine.Substring(13))
  $appPassword = $dbUri.UserInfo.Split(':')[1]
  "CREATE ROLE b2b_app LOGIN PASSWORD '$appPassword';" | & "$pgBin\psql.exe" -h 127.0.0.1 -p 55432 -U b2b_owner -d postgres -v ON_ERROR_STOP=1 | Out-Null
  & "$pgBin\createdb.exe" -h 127.0.0.1 -p 55432 -U b2b_owner -O b2b_app b2b_solution
}
Remove-Item Env:PGPASSWORD
Write-Output 'Isolated PostgreSQL ready on 127.0.0.1:55432. Credentials are in .env.local (not committed).'
