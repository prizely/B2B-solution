[CmdletBinding()]
param(
  [ValidateSet('install', 'check', 'run', 'help')][string]$Action = 'install',
  [string]$ProjectScript,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$ScriptArguments
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project
$package = Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json
$minimumNode = [version]($package.engines.node -replace '^>=', '')
$pinnedPnpm = $package.packageManager -replace '^pnpm@', ''
$toolsDir = Join-Path $project '.local\tools'
$pgBin = if ($env:POSTGRES_BIN) { $env:POSTGRES_BIN } else { Join-Path $env:ProgramFiles 'PostgreSQL\18\bin' }

function Show-Usage {
  Write-Host @'
Windows frontend and backend setup
  install-dependencies.bat install        Install the locked project dependencies and missing tools.
  install-dependencies.bat check          Check the tools and installed project packages.
  install-dependencies.bat run db:local   Start the project's local PostgreSQL database.
  install-dependencies.bat run migrate    Apply the database migrations.
  install-dependencies.bat run seed       Create the initial admin and template content.
  install-dependencies.bat run dev        Start the website and dashboard.

Double-clicking the batch file runs install. The run command also accepts other package.json scripts.
Portable tools live in .local\tools. Use POSTGRES_BIN for a custom PostgreSQL 18 bin directory.
'@
}

function Read-Version([string]$Program) {
  if (!$Program -or !(Test-Path -LiteralPath $Program -PathType Leaf)) { return }
  # Probe outside the repository so a global pnpm does not download another version during a check.
  Push-Location -LiteralPath ([IO.Path]::GetTempPath())
  try {
    $output = & $Program --version 2>$null
    if ($LASTEXITCODE -eq 0) { return (($output | Select-Object -Last 1) -replace '^v', '').Trim() }
  } catch { return } finally { Pop-Location }
}

function Install-PortableNode([string]$Release) {
  $ProgressPreference = 'SilentlyContinue'
  New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
  $filename = "$Release.zip"
  $base = "https://nodejs.org/dist/v$minimumNode"
  $archive = Join-Path $toolsDir $filename
  Write-Host "Downloading Node.js $minimumNode from nodejs.org..."
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $checksums = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 -Uri "$base/SHASUMS256.txt").Content
  $expected = [regex]::Match($checksums, ('(?im)^([0-9a-f]{64})\s+\*?' + [regex]::Escape($filename) + '\s*$'))
  if (!$expected.Success) { throw "The Node.js release does not list $filename." }
  try {
    Invoke-WebRequest -UseBasicParsing -TimeoutSec 300 -Uri "$base/$filename" -OutFile $archive
    $hasher = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($archive)
    try { $digest = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $hasher.Dispose() }
    if ($digest -ine $expected.Groups[1].Value) {
      throw 'The Node.js download failed its checksum verification.'
    }
    & "$env:SystemRoot\System32\tar.exe" -xf $archive -C $toolsDir
    if ($LASTEXITCODE -ne 0) { throw 'Could not extract the Node.js distribution.' }
    New-Item -ItemType File -Path (Join-Path $toolsDir "$Release\.ready") -Force | Out-Null
  } finally {
    if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
  }
}

try {
  if ($Action -eq 'help') { Show-Usage; exit 0 }
  if ($Action -eq 'run' -and (!$ProjectScript -or $ProjectScript -notin $package.scripts.PSObject.Properties.Name)) {
    throw "Choose a package.json script: $($package.scripts.PSObject.Properties.Name -join ', ')."
  }
  if ($Action -ne 'run' -and ($ProjectScript -or $ScriptArguments)) { throw "Unexpected arguments. Use install-dependencies.bat help." }
  $install = $Action -eq 'install'
  $systemArch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  $arch = switch ($systemArch) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { throw "Unsupported Windows architecture: $systemArch" } }
  $release = "node-v$minimumNode-win-$arch"
  $portable = Join-Path $toolsDir $release
  $node = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  $nodeVersion = Read-Version $node
  if (!$nodeVersion -or [version]$nodeVersion -lt $minimumNode) {
    $node = Join-Path $portable 'node.exe'
    $nodeVersion = if (Test-Path -LiteralPath (Join-Path $portable '.ready')) { Read-Version $node }
    if ($install -and $nodeVersion -ne $minimumNode.ToString()) {
      Install-PortableNode $release
      $nodeVersion = Read-Version $node
    }
  }
  $nodeOK = $nodeVersion -and [version]$nodeVersion -ge $minimumNode
  if ($nodeOK) { $env:Path = (Split-Path -Parent $node) + ';' + $env:Path }

  $pnpmDir = Join-Path $toolsDir "pnpm-$pinnedPnpm"
  $pnpm = Join-Path $pnpmDir 'pnpm.cmd'
  if (!(Test-Path -LiteralPath $pnpm)) {
    $pnpm = (Get-Command pnpm.cmd,pnpm.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  }
  $pnpmVersion = Read-Version $pnpm
  if ($install -and $pnpmVersion -ne $pinnedPnpm) {
    if (!$nodeOK) { throw "Node.js $minimumNode or newer is required." }
    $npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (!$npm) {
      if (!(Test-Path -LiteralPath (Join-Path $portable '.ready'))) { Install-PortableNode $release }
      $npm = Join-Path $portable 'npm.cmd'
    }
    & $npm install --global --prefix $pnpmDir --no-audit --no-fund --allow-scripts=pnpm "pnpm@$pinnedPnpm"
    if ($LASTEXITCODE -ne 0) { throw 'Could not install the pinned pnpm version.' }
    $pnpm = Join-Path $pnpmDir 'pnpm.cmd'
    $pnpmVersion = Read-Version $pnpm
  }

  $pgTools = @('psql.exe', 'initdb.exe', 'pg_ctl.exe')
  $missingPG = @($pgTools | Where-Object { !(Test-Path -LiteralPath (Join-Path $pgBin $_) -PathType Leaf) })
  if ($install -and $missingPG.Count -and !$env:POSTGRES_BIN) {
    if (!(Get-Command winget.exe -ErrorAction SilentlyContinue)) { throw "Install PostgreSQL 18 from postgresql.org or install Windows App Installer (winget), then rerun this file." }
    Write-Host 'Opening PostgreSQL 18 setup. Choose the server and command-line tools.'
    & winget.exe install --exact --id PostgreSQL.PostgreSQL.18 --source winget --interactive
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL installation did not complete.' }
    $missingPG = @($pgTools | Where-Object { !(Test-Path -LiteralPath (Join-Path $pgBin $_) -PathType Leaf) })
  }
  $pgVersion = if (!$missingPG.Count) { Read-Version (Join-Path $pgBin 'psql.exe') }
  $pgOK = $pgVersion -match '^psql \(PostgreSQL\) 18(?:\.|$)'
  $packages = @('next', 'payload', '@payloadcms/db-postgres', 'tsx')
  $missingPackages = @($packages | Where-Object { !(Test-Path -LiteralPath "node_modules/$_/package.json") })
  Write-Host "Node.js $nodeVersion (requires $minimumNode or newer)"
  Write-Host "pnpm $pnpmVersion (requires $pinnedPnpm)"
  Write-Host "PostgreSQL tools: $pgVersion (requires 18, in $pgBin)"
  if (!$nodeOK -or $pnpmVersion -ne $pinnedPnpm -or ($Action -ne 'run' -and !$pgOK)) {
    throw 'One or more tools are missing or incompatible. Run install, or set POSTGRES_BIN to your PostgreSQL 18 bin folder.'
  }
  if ($install) {
    $env:NODE_ENV = 'development'
    & $pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw 'Project dependency installation failed. Review the pnpm output above.' }
    Write-Host 'Frontend and backend dependencies are installed.'
    Write-Host 'For a new local site, run this batch file with: run db:local, run migrate, run seed, then run dev.'
  } elseif ($missingPackages.Count) {
    throw "Project dependencies are missing: $($missingPackages -join ', '). Run install."
  } elseif ($Action -eq 'run') {
    & $pnpm run $ProjectScript @ScriptArguments
    exit $LASTEXITCODE
  } else {
    Write-Host 'Frontend and backend dependencies are present.'
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
