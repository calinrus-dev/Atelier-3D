# Controles y licencias · plan ejecutado 0.6

## Criterios y resultado

1. Conservar los gestos existentes, añadir giro con botón derecho y separar clic de arrastre. Implementado; regresión web/nativa registrada en QA_REPORT.
2. Centralizar comandos, conflictos y etiquetas; configurar sin editar archivos. Implementado con 21 acciones, búsqueda, persistencia y restauración. WASD/flechas y modificadores continuos quedan reservados.
3. Afinar zoom y primera persona. Implementado: sensibilidad y velocidad independientes, cursor/centro, suavizado, velocidad al caminar, mirada con ambos botones y detención por foco. Captura continua validada en navegador; WebView2 falla y utiliza arrastre.
4. Añadir locomoción XR seleccionable y respetar la referencia física. Implementado: arco, colisión de destino, teletransporte, continuo, giros y calibración. Geometría probada; prueba de sesión física pendiente.
5. Activación firmada por instalación, 30 días y emisor independiente. Implementado y probado con IPC real, manipulación de firma, equipo incorrecto, persistencia y descarga del generador.
6. Distribución en escritorio con aplicación y gestor separados. Incluir guía y distinguir el ZIP distribuible de los archivos privados.

## Referencias técnicas consultadas

- [Unity XR Interaction Toolkit: locomotion](https://docs.unity3d.com/Packages/com.unity.xr.interaction.toolkit@3.2/manual/locomotion.html): separar movimiento continuo, teletransporte y giro. Se toma el patrón de interacción, no se integra el motor Unity.
- [WebXR Device API](https://www.w3.org/TR/webxr/): referencias, poses y activación de sesión. El diagnóstico no reemplaza pruebas con hardware.
- [Ed25519 dalek 2.2](https://docs.rs/ed25519-dalek/2.2.0/ed25519_dalek/): firma y verificación estricta, sin criptografía diseñada ad hoc.
- [Cargo targets](https://doc.rust-lang.org/cargo/reference/cargo-targets.html): required-features mantiene el emisor fuera del build normal.
- [MDN: requestPointerLock](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestPointerLock): activación y liberación del puntero. La incompatibilidad WebView2 se observó en este ejecutable; no se deduce compatibilidad general de que exista el método.

No se prometen importación nativa Unity/SketchUp, iluminación global ni compatibilidad con todos los dispositivos por estos cambios; mantienen el alcance y pendientes de 0.5.
