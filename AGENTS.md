# Atelier 3D: contexto y decisiones de trabajo

Estas instrucciones se aplican a todo el repositorio.

## Navegar antes de leer

- Empieza por `npm run context -- list` y el dominio de la tarea, por ejemplo `npm run context -- navigation`.
- Lee `docs/REPO_NAVIGATION_ES.md` solo si necesitas instalar o entender el mapa.
- Comprueba `npm run graph:status`. Si falta o está desactualizado, `npm run graph:setup` (primera vez) y `npm run graph:build`.
- Consulta `npm run graph -- query "símbolo o relación"` (presupuesto 1800 tokens), `explain`, `path` o `affected` antes de una lectura amplia.
- Abre las funciones, contratos y pruebas que devuelve la consulta; no cargues `graph.json` entero ni todos los archivos del repositorio.
- El grafo es una ayuda, no la fuente de verdad: comprueba el código y distingue relaciones extraídas de inferidas. No considera todas las conexiones dinámicas.
- Si Graphify no está disponible o la búsqueda falla, usa el mapa de dominios y `rg` acotado; el desarrollo no depende de Python.
- `packages/ui/tokens.css` se consulta directamente: Graphify 0.9.71 lo excluye por su filtro de archivos potencialmente sensibles.
- Tras cambiar código o mapa de dominios, actualiza el grafo al cerrar la tarea. Las consultas rechazan índices desactualizados.
- No índices recursos binarios, builds, claves, licencias, `Selector Starly` o historiales completos. Los documentos se consultan por enlaces.

## Fuente de estado

- La versión está en los manifiestos; la evidencia 1.0 está en `docs/VERIFICACION_ENTREGA_1_0_ES.md`.
- El siguiente alcance está en `docs/EVOLUTION_PLAN_ES.md`. Sus fases pendientes no son funciones entregadas.
- No uses el README histórico 0.6 o la auditoría inicial 1.0 como descripción actual de todas las funciones.

## Toda capacidad nueva debe ser utilizable como herramienta

- Modelo y validación en paquetes compartidos; UI, atajos y futura IA deben usar la misma operación tipada.
- Extiende `packages/scene-core/automation.ts` y los comandos actuales. Evita crear un segundo editor exclusivo para IA.
- Operaciones serializables con UUID, unidades, alcance y revisión; validar antes de mutar, commit atómico, deshacer y errores estructurados.
- Exponer capacidades nuevas al registro común de comandos cuando se introduzca; mientras tanto, mantener funciones de dominio independientes de React y documentar su contrato.
- Guardar/reabrir, migraciones y publicación forman parte de cada funcionalidad; separar estado de autor y estado temporal de visitante.
- La extensión de IA será opcional e instalable aparte. El núcleo, los proyectos y el visor exportado funcionan sin ella ni claves.
- No publiques la API de automatización de desarrollo como API de producción. No añadas claves al frontend, proyectos o exportaciones.
- Comportamientos declarativos acotados; no `eval` ni ejecución de código generado con acceso al sistema.
- Las reglas de España necesitan fuente oficial, versión, ámbito y evidencia. Un análisis geométrico no certifica cumplimiento.
- Conserva la identidad de recursos y objetos al optimizar, sustituir, reimportar o agrupar.

## Verificación

- Ejecuta las pruebas del dominio; añade regresiones cuando cambien contratos o comportamiento.
- `npm run context:check` y `npm run test:tooling` verifican la navegación del repositorio.
- Para cambios de producto: tipos, lint y pruebas aplicables; UI con navegador, backend con Rust, XR con dispositivos reales antes de declararlo compatible.
- No modifiques `Selector Starly`, datos del usuario, autoridad de licencias ni entregas históricas como parte de una tarea de desarrollo corriente.
