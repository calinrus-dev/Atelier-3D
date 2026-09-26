# Licencias de Atelier 3D

## Escritorio del titular que emite licencias

- **Atelier 3D** abre la aplicación. Instalada en %LOCALAPPDATA%\Atelier 3D.
- **Licencias Atelier 3D** abre el gestor local en el navegador. Carpeta: \Atelier 3D Licencias. Es solo para ti.
- **Atelier-3D-v0.9.5.zip**, en el escritorio, contiene el instalador que puedes pasar al otro ordenador. No lleva el gestor ni tu licencia ni documentación interna.

Tu licencia está activada. Hay una copia en la carpeta de licencias. Su caducidad exacta se muestra en Configuración → Licencia. Cada licencia dura **30 días desde que la generas**, no desde su primera apertura.

## Emitir la del otro ordenador

1. Allí, abrir Atelier 3D y copiar el código de la pantalla Activación. También está en Configuración → Licencia.
2. En tu ordenador, abrir **Licencias Atelier 3D**, indicar el titular y pegar ese código completo.
3. Pulsar **Generar licencia de 30 días**. Se guarda automáticamente en **Llaves**, dentro de la carpeta del generador. **Abrir carpeta Llaves** permite localizarla y **Guardar otra copia…** permite descargarla de nuevo.
4. Pasar únicamente el archivo .atelier-license al titular. En su app, **Abrir archivo de licencia…**.

Puedes buscar emisiones, filtrar y usar **Preparar renovación** para rellenar titular/equipo sin emitir todavía. Una nueva licencia tiene su propio periodo desde la emisión. Generar otra no amplía automáticamente la fecha de una anterior. **Archivar** mueve el archivo a Llaves/Archivadas y no revoca la copia entregada. La segunda licencia todavía no está emitida: falta el código real de ese ordenador. No hay límite artificial de dos emisiones en el gestor.

## Funcionamiento y límites

La app comprueba la firma Ed25519 con una clave pública integrada y compara el código de Windows. La clave privada no está dentro de la app, del ZIP ni del proyecto. El generador la carga desde **%LOCALAPPDATA%\Atelier3D-LicenseManager\issuer-key.dpapi**, cifrada mediante DPAPI para tu cuenta de Windows. Las copias emitidas se guardan en **Llaves junto al ejecutable**. Las emisiones antiguas de la subcarpeta issued se migran automáticamente, sin recuperar las ya archivadas.

Conserva una copia de seguridad completa de tu perfil de Windows antes de reinstalar. Copiar solo el EXE del gestor o el archivo DPAPI a otro usuario/equipo no garantiza recuperar la clave. La exportación portable y recuperación de la autoridad emisora todavía no están implementadas. No borres ni regeneres esa clave: las versiones actuales de la app esperan su clave pública concreta.

El vínculo identifica la instalación de Windows mediante un hash de MachineGuid; reinstalar puede requerir otra licencia y un sistema clonado podría compartirlo. El reloj se contrasta con la última fecha local guardada. Es una activación offline: no hay revocación remota, tiempo de servidor ni protección contra un administrador que modifique el programa o sus datos.

Al caducar, la interfaz solicita renovación y los comandos nativos de creación/exportación quedan bloqueados. El documento abierto se conserva y los guardados de recuperación siguen permitidos. Las publicaciones web ya exportadas funcionan de forma independiente y no llevan la licencia del editor.

La app es Windows x64 y requiere WebView2/GPU WebGL 2. MP4 requiere FFmpeg externo, disponible o seleccionado desde la aplicación. No se ha ensayado en todos los Windows ni en una máquina limpia. La firma de los archivos de licencia no equivale a firmar el ejecutable o el instalador: Authenticode está preparado pero pendiente de certificado.
