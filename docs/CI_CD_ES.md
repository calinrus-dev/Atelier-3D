# Compilación y distribución automatizadas

El repositorio es público en modo Source-Available (propietario, todos los derechos reservados): https://github.com/calinrus-dev/Atelier-3D.

`CI` se ejecuta en pushes a main/master y en pull requests, evitando ejecutar dos veces los cambios de Dependabot. En Linux comprueba tipos, lint, pruebas de documentos, catálogo, compilación de producción y recorridos Playwright (editor, IFC/PDF y tutorial completo). Los recorridos de navegador se reparten entre tres runners Linux. Cada grupo conserva su informe y sus trazas aunque falle otro grupo. En Windows comprueba formato, Clippy, pruebas nativas de almacenamiento/licencias/exportación y codificación/decodificación H.264/AAC. También construye el complemento opcional y verifica el transporte del agente y MCP contra un servidor local. Node y Rust están fijados; npm y Cargo usan sus lockfiles. Las pruebas no necesitan claves reales ni proyectos del usuario.

`Windows distribution` se lanza manualmente o con una etiqueta `vX.Y.Z`. Primero exige la misma CI, compila NSIS, comprueba los archivos de producción, prepara un ZIP que contiene únicamente el instalador y prueba la instalación/activación en un runner desechable. Guarda evidencias aparte. Una etiqueta debe coincidir con package.json, Cargo.toml y tauri.conf.json; genera una release **borrador**. La ejecución manual produce artefactos sin publicar una release. La distribución adjunta también el ejecutable del complemento, su huella SHA-256 y su inventario CycloneDX. Cada instalador acepta el complemento construido junto a él.

La instalación de prueba verifica arranque sin licencia y presencia del codificador; no sustituye la validación de edición/exportación en el ejecutable activado ni las pruebas físicas XR, AR y mandos.

Tras publicar la release en GitHub, ejecuta `Verify public Windows installer` con la huella SHA-256 del paquete `Atelier-3D-vX.Y.Z.zip`. El runner descarga el archivo desde la release del repositorio, comprueba su huella y ejecuta la prueba de instalación. El informe conserva el enlace, la huella, el resultado del arranque y una captura de la activación.

## Firma opcional

En el entorno GitHub `release`, `ATELIER_SIGNING_ENABLED=true` activa firma Authenticode. Requiere los secretos `ATELIER_CERTIFICATE_BASE64` (PFX) y `ATELIER_CERTIFICATE_PASSWORD`. El certificado debe admitir firma de código; se importa temporalmente, se usa para el runtime, aplicación e instalador y se retira al terminar. Si se activa sin secretos válidos, la compilación falla. Sin activar la variable, el instalador queda sin firma Authenticode. Los servicios de firma con hardware/identidad remota requieren adaptar `sign-windows.ps1` a ese proveedor.

La autoridad Ed25519 de licencias es independiente: no se carga en Actions. El emisor privado, las licencias emitidas y las copias de autoridad no se incluyen en los artefactos públicos ni en el ZIP. Los avisos legales de modelos y dependencias sí se conservan dentro de la aplicación.

## Mantenimiento

Las acciones externas están fijadas por SHA, con permisos de lectura salvo el job que crea el borrador. Dependabot propone actualizaciones mensuales. Los informes de prueba caducan a los 14 días y los artefactos de distribución a los 30; las releases conservan sus adjuntos. No se ha implementado un actualizador automático de la aplicación mediante estos workflows.

Referencias: [Tauri: GitHub Actions](https://v2.tauri.app/distribute/pipelines/github/), [GitHub: uso seguro de workflows](https://docs.github.com/en/actions/reference/security/secure-use), [Playwright: CI](https://playwright.dev/docs/ci-intro).
