param([Parameter(Mandatory=$true)][string]$BinaryPath,[switch]$VerifyOnly)
$ErrorActionPreference='Stop'
$atelierBinary=(Resolve-Path -LiteralPath $BinaryPath).Path
if([IO.Path]::GetExtension($atelierBinary) -notin @('.exe','.dll','.msi')){throw 'Formato no autorizado para firma'}
if(-not $VerifyOnly){
  $atelierThumbprint=$env:ATELIER_SIGN_CERT_SHA1
  if($atelierThumbprint -notmatch '^[A-Fa-f0-9]{40}$'){throw 'Configura ATELIER_SIGN_CERT_SHA1 con la huella de tu certificado de firma de código. No se genera un certificado de confianza automáticamente.'}
  $atelierCertificate=Get-Item -LiteralPath "Cert:\CurrentUser\My\$atelierThumbprint" -ErrorAction Stop
  if(-not $atelierCertificate.HasPrivateKey -or $atelierCertificate.NotAfter -le (Get-Date)){throw 'El certificado no tiene clave privada o está caducado'}
  if(-not ($atelierCertificate.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3')){throw 'El certificado no admite firma de código'}
  $atelierSignTool=$env:ATELIER_SIGNTOOL
  if(-not $atelierSignTool){$atelierSignTool=(Get-ChildItem -Path "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1).FullName}
  if(-not $atelierSignTool -or -not (Test-Path -LiteralPath $atelierSignTool)){throw 'No se encuentra signtool.exe. Instala el SDK de Windows o configura ATELIER_SIGNTOOL.'}
  $atelierTimestamp=$env:ATELIER_SIGN_TIMESTAMP
  if(-not $atelierTimestamp){$atelierTimestamp='http://timestamp.digicert.com'}
  if($atelierTimestamp -notmatch '^https?://'){throw 'El servidor de sello temporal debe ser HTTP o HTTPS'}
  & $atelierSignTool sign /sha1 $atelierThumbprint /fd SHA256 /tr $atelierTimestamp /td SHA256 $atelierBinary
  if($LASTEXITCODE -ne 0){throw 'La firma ha fallado; no distribuir este resultado como firmado'}
}
$atelierSignature=Get-AuthenticodeSignature -LiteralPath $atelierBinary
if($atelierSignature.Status -ne 'Valid'){throw "Firma no válida: $($atelierSignature.Status)"}
if(-not $VerifyOnly -and $atelierSignature.SignerCertificate.Thumbprint -ne $atelierThumbprint){throw 'La identidad firmante no coincide con la configurada'}
Write-Output 'Firma Authenticode validada.'
