$ErrorActionPreference='Stop'
$atelierCertificatePath=Join-Path ([IO.Path]::GetTempPath()) ('atelier-sign-'+[guid]::NewGuid()+'.pfx')
$atelierCertificateThumbprint=$null
try {
  if ($env:ATELIER_SIGNING_ENABLED -eq 'true') {
    if (-not $env:ATELIER_CERTIFICATE_BASE64 -or -not $env:ATELIER_CERTIFICATE_PASSWORD) { throw 'La firma está activada pero faltan los secretos del certificado.' }
    [IO.File]::WriteAllBytes($atelierCertificatePath,[Convert]::FromBase64String($env:ATELIER_CERTIFICATE_BASE64))
    $atelierPassword=ConvertTo-SecureString $env:ATELIER_CERTIFICATE_PASSWORD -AsPlainText -Force
    $atelierCertificate=Import-PfxCertificate -FilePath $atelierCertificatePath -CertStoreLocation Cert:\CurrentUser\My -Password $atelierPassword
    $atelierCertificateThumbprint=$atelierCertificate.Thumbprint
    $env:ATELIER_SIGN_CERT_SHA1=$atelierCertificateThumbprint
  }
  & node scripts/build-agent-extension.mjs
  if ($LASTEXITCODE -ne 0) { throw 'La compilación del complemento de agente ha fallado.' }
  if ($env:ATELIER_SIGNING_ENABLED -eq 'true') {
    & "$PSScriptRoot/build-signed.ps1"
  } else {
    & npx tauri build --config apps/desktop/src-tauri/tauri.conf.json --bundles nsis -- --locked
    if ($LASTEXITCODE -ne 0) { throw 'La compilación del instalador ha fallado.' }
  }
} finally {
  if (Test-Path -LiteralPath $atelierCertificatePath) { Remove-Item -LiteralPath $atelierCertificatePath -Force }
  if ($atelierCertificateThumbprint) { Remove-Item -LiteralPath "Cert:\CurrentUser\My\$atelierCertificateThumbprint" -Force }
  Remove-Item Env:\ATELIER_CERTIFICATE_BASE64 -ErrorAction SilentlyContinue
  Remove-Item Env:\ATELIER_CERTIFICATE_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:\ATELIER_SIGN_CERT_SHA1 -ErrorAction SilentlyContinue
}
