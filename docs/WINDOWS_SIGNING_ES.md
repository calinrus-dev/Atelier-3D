# Firma de distribución

La entrega 0.9.5 se genera sin Authenticode por indicación del usuario, que aún no dispone de certificado. La firma Ed25519 de las licencias es independiente y permanece activa.

Para una futura entrega firmada, instalar un certificado de firma de código de confianza con su clave privada en CurrentUser/My. Definir `ATELIER_SIGN_CERT_SHA1` (40 caracteres hexadecimales), opcionalmente `ATELIER_SIGNTOOL` y `ATELIER_SIGN_TIMESTAMP`. Ninguna contraseña o clave se guarda en este repositorio.

Desde la raíz: `powershell -NoProfile -File scripts/build-signed.ps1`. Tauri entrega cada binario a `scripts/sign-windows.ps1`; el script falla si falta identidad, signtool, sello temporal o verificación válida. Se debe comprobar también el instalador final con `powershell -NoProfile -File scripts/sign-windows.ps1 -BinaryPath RUTA -VerifyOnly`.

Un servicio de firma remota puede sustituir el comando mediante un archivo de configuración privado. El generador de licencias se firma aparte con el mismo script antes de entregar al propietario. No se incluye en la distribución de la aplicación ni se comparte la autoridad emisora.

Ninguna firma garantiza ausencia de alertas de antivirus o una reputación SmartScreen inmediata. Integración preparada y comprobación de ausencia de certificado probada; firma real pendiente de certificado.
