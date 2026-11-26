param([switch]$StartExisting)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$pgBin = if ($env:POSTGRES_BIN) { $env:POSTGRES_BIN } else { Join-Path $env:ProgramFiles 'PostgreSQL\18\bin' }
$localDir = Join-Path $project '.local'
$dataDir = Join-Path $localDir 'postgres'
$envFile = Join-Path $project '.env.local'
$passwordFile = Join-Path $localDir 'owner-password'
$dbHost = '127.0.0.1'
$dbPort = 55432
function Start-ProjectDatabase {
  & "$pgBin\pg_ctl.exe" -D $dataDir status *> $null
  $statusCode = $LASTEXITCODE
  if ($statusCode -eq 3) {
    Write-Host "Starting the project database on port $dbPort..."
    $pgProcess = Start-Process -FilePath "$pgBin\pg_ctl.exe" -ArgumentList @('-D', ('"' + $dataDir + '"'), '-l', ('"' + (Join-Path $localDir 'postgres.log') + '"'), '-o', ('"-p ' + $dbPort + ' -h 127.0.0.1"'), '-w', 'start') -WindowStyle Hidden -PassThru
    $pgProcess.WaitForExit()
    if ($pgProcess.ExitCode -ne 0) {
      # Another launcher may have started this same data directory in the meantime.
      & "$pgBin\pg_ctl.exe" -D $dataDir status *> $null
      if ($LASTEXITCODE -ne 0) { throw 'Database start failed; inspect .local/postgres.log.' }
    }
  } elseif ($statusCode -ne 0) {
    throw 'Unable to inspect the local PostgreSQL cluster; inspect .local/postgres.log.'
  }
}
if ($StartExisting) {
  # A separately managed PostgreSQL can also be serving this endpoint.
  & "$pgBin\pg_isready.exe" -q -h 127.0.0.1 -p $dbPort -t 2
  if ($LASTEXITCODE -eq 0) { exit 0 }
  if (!(Test-Path -LiteralPath (Join-Path $dataDir 'PG_VERSION') -PathType Leaf)) {
    throw 'The project database has not been initialized. Run db:local first.'
  }
  Start-ProjectDatabase
  # A postmaster can have a PID while still replaying its recovery log.
  $deadline = [DateTime]::UtcNow.AddSeconds(60)
  do {
    & "$pgBin\pg_isready.exe" -q -h 127.0.0.1 -p $dbPort -t 2
    if ($LASTEXITCODE -eq 0) { exit 0 }
    Start-Sleep -Milliseconds 300
  } while ([DateTime]::UtcNow -lt $deadline)
  throw 'The project database did not become ready within 60 seconds. Check .local/postgres.log.'
}
function New-Secret([int]$length) {
  $bytes = New-Object byte[] $length
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  return ([BitConverter]::ToString($bytes)).Replace('-', '')
}
function Quote-SqlLiteral([string]$value) { return "'" + $value.Replace("'", "''") + "'" }
function Quote-SqlIdentifier([string]$value) { return '"' + $value.Replace('"', '""') + '"' }
function Invoke-PostgresQuery([string]$sql, [string]$userName, [string]$databaseName, [string]$failure) {
  # A quoted conninfo value also handles database names containing '=' safely.
  $database = "dbname='" + $databaseName.Replace('\', '\\').Replace("'", "\'") + "'"
  try {
    $result = $sql | & "$pgBin\psql.exe" -X -w -h $dbHost -p $dbPort -U $userName -d $database -qAt -v ON_ERROR_STOP=1 2> $null
    $exitCode = $LASTEXITCODE
  } catch { throw $failure }
  # Do not echo SQL errors: a failed CREATE ROLE can include its password.
  if ($exitCode -ne 0) { throw $failure }
  return $result
}
foreach ($program in @('initdb.exe', 'pg_ctl.exe', 'psql.exe')) {
  if (!(Test-Path -LiteralPath (Join-Path $pgBin $program) -PathType Leaf)) {
    throw "PostgreSQL tools are missing from $pgBin."
  }
}
if (!(Test-Path $envFile)) {
  if (Test-Path -LiteralPath (Join-Path $dataDir 'PG_VERSION')) {
    throw 'An existing local cluster has no .env.local. Restore its configuration before continuing.'
  }
  New-Item -ItemType Directory -Path $localDir -Force | Out-Null
  $appPassword = New-Secret 24
  if (!(Test-Path -LiteralPath $passwordFile)) {
    New-Secret 24 | Set-Content -LiteralPath $passwordFile -NoNewline -Encoding ascii
  }
  $secret = New-Secret 48
  $adminPassword = New-Secret 16
  @("DATABASE_URL=postgresql://b2b_app:$appPassword@127.0.0.1:55432/B2B", "PAYLOAD_SECRET=$secret", 'SERVER_URL=http://127.0.0.1:3000', 'TEMPLATE_MODE=false', 'ENABLE_CUSTOMIZER=true', 'PAYLOAD_DB_PUSH=false', 'ADMIN_EMAIL=admin@local.test', "ADMIN_PASSWORD=$adminPassword", 'MEDIA_DIR=./media') | Set-Content -LiteralPath $envFile -Encoding utf8
}
$databaseUrl = $null
foreach ($line in Get-Content -LiteralPath $envFile) {
  if ($line -cmatch '^\s*(?:export\s+)?DATABASE_URL\s*=(.*)$') { $databaseUrl = $Matches[1].Trim() }
}
if ($databaseUrl -match '^"([^"]*)"\s*(?:#.*)?$' -or $databaseUrl -match "^'([^']*)'\s*(?:#.*)?$") {
  $databaseUrl = $Matches[1]
} elseif ($null -ne $databaseUrl) {
  $databaseUrl = ($databaseUrl -replace '#.*$', '').Trim()
}
try { $dbUri = [Uri]$databaseUrl } catch { throw '.env.local DATABASE_URL is not a valid PostgreSQL URL.' }
if (!$dbUri -or !$dbUri.IsAbsoluteUri -or $dbUri.Scheme -notin @('postgres', 'postgresql')) {
  throw '.env.local must contain a PostgreSQL DATABASE_URL.'
}
if ($dbUri.DnsSafeHost -notin @('127.0.0.1', 'localhost') -or $dbUri.Port -ne $dbPort -or $dbUri.Query -or $dbUri.Fragment) {
  throw 'DATABASE_URL must target the managed local cluster at 127.0.0.1 or localhost:55432, without query parameters or a fragment.'
}
$dbHost = $dbUri.DnsSafeHost
$separator = $dbUri.UserInfo.IndexOf(':')
if ($separator -lt 1 -or $dbUri.AbsolutePath.Length -le 1) {
  throw 'DATABASE_URL must include a user, password, and database name.'
}
$appUser = [Uri]::UnescapeDataString($dbUri.UserInfo.Substring(0, $separator))
$appPassword = [Uri]::UnescapeDataString($dbUri.UserInfo.Substring($separator + 1))
$dbName = [Uri]::UnescapeDataString($dbUri.AbsolutePath.Substring(1))
if (!$appPassword -or $appUser.Contains([char]0) -or $appPassword.Contains([char]0) -or $dbName.Contains([char]0) -or [Text.Encoding]::UTF8.GetByteCount($appUser) -gt 63 -or [Text.Encoding]::UTF8.GetByteCount($dbName) -gt 63) {
  throw 'DATABASE_URL requires a nonempty password and valid PostgreSQL names of at most 63 UTF-8 bytes.'
}
if (!(Test-Path -LiteralPath $passwordFile -PathType Leaf)) {
  throw 'Missing .local/owner-password for the configured local database. Restore local credentials before initializing or starting PostgreSQL.'
}
$ownerPassword = Get-Content -LiteralPath $passwordFile -Raw
if ($ownerPassword) { $ownerPassword = $ownerPassword.TrimEnd([char[]]"`r`n") }
if (!$ownerPassword) { throw '.local/owner-password is empty. Restore local credentials before continuing.' }

$pgEnvironment = @{}
foreach ($name in @('PGPASSWORD', 'PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'PGOPTIONS', 'PGCLIENTENCODING', 'PGCONNECT_TIMEOUT')) {
  $pgEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$savedOutputEncoding = $OutputEncoding
$savedConsoleEncoding = [Console]::OutputEncoding
try {
  foreach ($name in $pgEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
  $env:PGCLIENTENCODING = 'UTF8'
  $env:PGCONNECT_TIMEOUT = '5'
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  [Console]::OutputEncoding = $OutputEncoding
  if (!(Test-Path -LiteralPath (Join-Path $dataDir 'PG_VERSION'))) {
    & "$pgBin\initdb.exe" -D $dataDir -U b2b_owner --encoding=UTF8 --locale=C --auth=scram-sha-256 "--pwfile=$passwordFile" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Database initialization failed.' }
  }
  Start-ProjectDatabase
  $env:PGPASSWORD = $ownerPassword
  $serverDataDir = Invoke-PostgresQuery 'SHOW data_directory;' 'b2b_owner' 'postgres' 'Cannot connect to the managed local cluster with .local/owner-password.'
  if ([IO.Path]::GetFullPath($serverDataDir).TrimEnd([char[]]'\/') -ine [IO.Path]::GetFullPath($dataDir).TrimEnd([char[]]'\/')) {
    throw 'The configured port belongs to a different PostgreSQL cluster. No roles or databases were changed.'
  }
  $roleExists = Invoke-PostgresQuery ("SET standard_conforming_strings = on; SELECT 1 FROM pg_roles WHERE rolname = " + (Quote-SqlLiteral $appUser) + ';') 'b2b_owner' 'postgres' 'Could not inspect the configured database role.'
  if ($roleExists -ne '1') {
    Invoke-PostgresQuery ("SET standard_conforming_strings = on; CREATE ROLE " + (Quote-SqlIdentifier $appUser) + ' LOGIN PASSWORD ' + (Quote-SqlLiteral $appPassword) + ';') 'b2b_owner' 'postgres' 'Could not create the configured database role.' | Out-Null
  }
  $dbExists = Invoke-PostgresQuery ("SET standard_conforming_strings = on; SELECT 1 FROM pg_database WHERE datname = " + (Quote-SqlLiteral $dbName) + ';') 'b2b_owner' 'postgres' 'Could not inspect the configured database.'
  if ($dbExists -ne '1') {
    Invoke-PostgresQuery ('CREATE DATABASE ' + (Quote-SqlIdentifier $dbName) + ' OWNER ' + (Quote-SqlIdentifier $appUser) + ';') 'b2b_owner' 'postgres' 'Could not create the configured database.' | Out-Null
  }
  $env:PGPASSWORD = $appPassword
  Invoke-PostgresQuery 'SELECT 1;' $appUser $dbName 'Configured database login failed. Existing role passwords were not changed; check DATABASE_URL credentials.' | Out-Null
} finally {
  foreach ($name in $pgEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $pgEnvironment[$name], 'Process') }
  $OutputEncoding = $savedOutputEncoding
  [Console]::OutputEncoding = $savedConsoleEncoding
}
Write-Output "Isolated PostgreSQL ready at ${dbHost}:${dbPort}, database $dbName. Credentials are in .env.local (not committed)."
