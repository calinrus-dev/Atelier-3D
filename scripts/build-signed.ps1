$ErrorActionPreference='Stop'
if($env:ATELIER_SIGN_CERT_SHA1 -notmatch '^[A-Fa-f0-9]{40}$'){throw 'Falta ATELIER_SIGN_CERT_SHA1. Esta opción requiere un certificado de firma de código.'}
$atelierRepo=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$atelierConfig=Join-Path ([IO.Path]::GetTempPath()) ('atelier-signing-'+[guid]::NewGuid().ToString()+'.json')
$atelierSettings=@{bundle=@{windows=@{signCommand=@{cmd='powershell.exe';args=@('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',(Join-Path $PSScriptRoot 'sign-windows.ps1'),'-BinaryPath','%1')}}}}
$atelierSettings | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $atelierConfig -Encoding UTF8
Push-Location -LiteralPath $atelierRepo
try{
 & npx tauri build --config apps/desktop/src-tauri/tauri.conf.json --config $atelierConfig --bundles nsis -- --locked
 if($LASTEXITCODE -ne 0){throw 'No se ha completado la compilación firmada'}
}finally{Pop-Location;Remove-Item -LiteralPath $atelierConfig -Force}
