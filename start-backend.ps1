$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$settings = Join-Path $backend '.env.local'
if (-not (Test-Path -LiteralPath $settings)) {
    throw 'Missing backend/.env.local. Configure the Razorpay test credentials first.'
}
foreach ($line in [System.IO.File]::ReadAllLines($settings)) {
    if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
if (-not $env:RAZORPAY_KEY_ID -or -not $env:RAZORPAY_KEY_SECRET -or -not $env:RAZORPAY_WEBHOOK_SECRET) {
    throw 'The Razorpay test credentials in backend/.env.local are incomplete.'
}
if (-not $env:RAZORPAY_KEY_ID.StartsWith('rzp_test_')) {
    throw 'This local launcher accepts Razorpay test keys only.'
}
Push-Location $backend
try {
    & mvn.cmd spring-boot:run '-Dspring-boot.run.profiles=dev'
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally { Pop-Location }
