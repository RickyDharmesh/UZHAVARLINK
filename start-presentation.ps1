$ErrorActionPreference = 'Stop'
$env:RAZORPAY_KEY_ID = ''
$env:RAZORPAY_KEY_SECRET = ''
$env:RAZORPAY_WEBHOOK_SECRET = ''
Push-Location (Join-Path $PSScriptRoot 'backend')
try {
    & mvn.cmd -o spring-boot:run '-Dspring-boot.run.profiles=dev'
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally { Pop-Location }
