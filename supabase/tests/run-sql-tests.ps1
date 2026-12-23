# ============================================================================
# FacePay local SQL test runner (isolated PostgreSQL 16 instance only).
# Recreates a throwaway database, loads the Supabase auth shim, the baseline
# schema, the hardening migration and the SQL test suite. NEVER point this at
# a production / remote database: it drops and recreates the target database.
#
# Prereqs: PostgreSQL 16 client/server binaries installed locally, a running
# local cluster reachable on $Port with trust/password auth for $User.
# ============================================================================
param(
  [string]$Psql = 'C:\Program Files\PostgreSQL\16\bin\psql.exe',
  [string]$DbHost = 'localhost',
  [int]$Port = 55432,
  [string]$User = 'postgres',
  [string]$Database = 'facepay_test'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$binDir = Split-Path -Parent $Psql
$createdb = Join-Path $binDir 'createdb.exe'
$dropdb = Join-Path $binDir 'dropdb.exe'
$logDir = Join-Path $env:TEMP 'facepay-sql-test-logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$env:PGPASSWORD = ''

$target = @('-h', $DbHost, '-p', "$Port", '-U', $User)
& $dropdb @target --if-exists $Database 2>$null | Out-Null
& $createdb @target $Database 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Could not create test database '$Database' on ${DbHost}:${Port}. Is the local test cluster running?" }

$files = @(
  @{ Name = 'bootstrap (auth shim)'; Path = (Join-Path $root 'supabase\tests\00_harness_bootstrap.sql') },
  @{ Name = 'baseline schema';        Path = (Join-Path $root 'supabase\reset_and_init.sql') },
  @{ Name = 'hardening migration';    Path = (Join-Path $root 'supabase\migrations\20261220_security_hardening_and_collections.sql') },
  @{ Name = 'biometric migration';    Path = (Join-Path $root 'supabase\migrations\20261221_mandatory_biometric_payments.sql') },
  @{ Name = 'security & payment tests'; Path = (Join-Path $root 'supabase\tests\01_security_and_payment_tests.sql') }
)

$ErrorActionPreference = 'Continue'
$totalPass = 0
foreach ($f in $files) {
  $log = Join-Path $logDir ((Split-Path -Leaf $f.Path) + '.log')
  & $Psql @target -d $Database -v ON_ERROR_STOP=1 -q -f $f.Path 2>&1 | Out-File -FilePath $log -Encoding utf8
  $code = $LASTEXITCODE
  $logText = Get-Content -Raw -Path $log
  if ($null -eq $logText) { $logText = '' }
  if ($code -ne 0) {
    Write-Host "FAILED loading: $($f.Name) (exit $code); assertions passed before failure: $(([regex]::Matches($logText, 'PASS: ')).Count)" -ForegroundColor Red
    ($logText -split "`r?`n" | Where-Object { $_ -match '^\s*psql:.*ERROR|^\s*ERROR|ASSERTION FAILED|DETAIL:|CONTEXT:|^LINE \d+|^psql.*line \d+' } | Select-Object -Last 12) | ForEach-Object { Write-Host $_ }
    ($logText -split "`r?`n" | Where-Object { $_ -match 'PASS: ' } | Select-Object -Last 2) | ForEach-Object { Write-Host "last -> $_" }
    exit 1
  }
  $passCount = ([regex]::Matches($logText, 'PASS: ')).Count
  if ($f.Name -eq 'security & payment tests') { $totalPass = $passCount }
  Write-Host ("OK  {0,-24} assertions passed: {1}" -f $f.Name, $passCount) -ForegroundColor Green
}

Write-Host ""
Write-Host "Summary: $totalPass SQL assertions passed against throwaway database '$Database' on ${DbHost}:${Port}." -ForegroundColor Green
$finalText = Get-Content -Raw -Path (Join-Path $logDir '01_security_and_payment_tests.sql.log')
if ($null -eq $finalText) { $finalText = '' }
$evidence = [regex]::Match($finalText, 'final_state\s*\|[^\r\n]+')
if ($evidence.Success) { Write-Host ("Evidence row: " + ($evidence.Value -replace '\s+', ' ')) }
