# Navegar Atelier 3D con un grafo

Integración del 28/09/2026. [Graphify oficial](https://github.com/Graphify-Labs/graphify), paquete **graphifyy 0.9.71** (dos letras y), instalado en un entorno de desarrollo aislado. `tools/graphify/uv.lock` fija también las dependencias transitivas. No forma parte de npm, Tauri, el instalador ni el visor publicado.

## Preparación y uso

Requiere Git, Node y [uv](https://docs.astral.sh/uv/getting-started/installation/). El entorno usa Python 3.13; uv puede obtenerlo si no está instalado. Ejecutar desde la raíz:

```powershell
npm run graph:setup
npm run graph:build
npm run context -- list
npm run context -- commands
npm run graph -- query "applyEditorTransaction transactionSchema"
npm run graph -- explain "applyEditorTransaction"
npm run graph -- affected "applyEditorTransaction"
npm run graph -- path "applyEditorTransaction" "validateProject"
npm run graph:status
```

La integración con Codex reside en [AGENTS.md](../AGENTS.md); no necesita cambiar la configuración global, instalar un servidor o registrar hooks. Funciona también desde una terminal sin agente. El comando `graph` acepta solo las operaciones descritas, para que sus rutas habituales no activen extracción semántica ni proveedores de IA.

`graph:setup` instala desde el lockfile. Las consultas posteriores usan `--no-sync`: no actualizan paquetes ni necesitan descargar dependencias. `graph:build` analiza código local con AST, actualiza cambios y elimina referencias que el extractor detecta como borradas; agrupa por conectividad y nombra cada grupo por un símbolo central y su paquete. La agrupación automática puede cruzar carpetas. Las diez rutas de `context` añaden una clasificación funcional revisada a mano: interfaz, comandos, comportamientos, audio, XR, navegación, arquitectura, render, importación y exportación.

## Archivos generados

- `graphify-out/graph.html`: mapa interactivo de Graphify.
- `graphify-out/GRAPH_REPORT.md`: resumen de conexiones y comunidades.
- `graphify-out/wiki/index.md`: entrada de lectura por comunidades para agentes.
- `graphify-out/graph.json`: grafo para consultas; no leerlo entero en el chat.
- `graphify-out/atelier-stamp.json`: fecha, huella de entradas y del grafo, y recuentos.

Todo el directorio está ignorado en Git. Cada checkout lo genera con las mismas herramientas fijadas. El HTML del proveedor puede usar bibliotecas web externas; las consultas CLI y el wiki son la ruta local para trabajar sin navegador/conexión. La integración no utiliza claves ni envía código a un modelo.

`graph:status` sale con código 1 si falta el índice o está desactualizado. Detecta cambios en archivos versionados y nuevos no ignorados, incluidos modificaciones sin commit, nombres y eliminaciones. También detecta alteraciones del propio grafo. La huella es deliberadamente conservadora: cambios documentales/configuración pueden pedir reconstrucción aunque no creen nodos nuevos. Si se edita mientras se construye, no se marca el resultado como vigente. Un cierre abrupto puede dejar `graphify-out/atelier-build.lock`; comprobar que no haya otra indexación y eliminar únicamente ese archivo antes de repetir.

## Recorrido recomendado para Codex

1. Elegir dominio: `npm run context -- xr` devuelve entradas, límites conocidos y pruebas.
2. Comprobar vigencia y construir si hace falta.
3. Consultar símbolos o relaciones; `query` limita la respuesta a 1800 tokens. La consulta usa coincidencias y recorrido del grafo, no comprensión garantizada del español. Si una frase no encuentra nada, usar el nombre del símbolo.
4. Comprobar dependientes con `affected` antes de cambiar un contrato. Es análisis estático; no sustituye las pruebas.
5. Leer fragmentos de código y tests relevantes. Usar `rg` por rutas para CSS, enlaces dinámicos, tipos no resueltos y resultados ambiguos.
6. Cambiar, validar, actualizar el mapa si cambian rutas y reconstruir.

Ejemplo: para un ventilador, empezar por `context behaviors`; revisar `behaviorProgress`, luego `BehaviorPanel` y sus consumidores. Para un cambio de AR, empezar por `xr`; el código actual de VR no demuestra soporte AR. Para temas, el archivo `packages/ui/tokens.css` debe abrirse directamente: el filtro de seguridad de Graphify lo omite por su nombre, aunque aquí contenga estilos.

El informe puede contener nodos poco informativos, conexiones inferidas y agrupaciones imperfectas. No usar ausencia en el mapa como prueba de que una función no existe, ni métricas promocionales de ahorro como una medición de este proyecto. Se conserva `rg` como alternativa.

## Mantenimiento y herramientas complementarias

`tools/repo-domains.json` es la lista compacta de rutas y pruebas. `npm run context:check` verifica sus referencias; `npm run test:tooling` cubre invalidación por edición, alta, cambio de nombre, borrado y manipulación del índice. Ambos se ejecutan en CI sin instalar Graphify. La generación completa se hace localmente y se valida con consultas reales al integrar o actualizar la versión del extractor.

Se reutilizan TypeScript, ESLint, Zod, Vitest y Playwright ya presentes: tipos, contratos y pruebas son evidencia más fuerte que una arista del grafo. [Knip](https://knip.dev/overview/getting-started) queda como herramienta candidata para detectar código/dependencias sin uso tras extraer módulos; requiere configurar entradas Vite, workers, scripts y Tauri antes de aceptar sus hallazgos. No se instala automáticamente ni se borra código basándose solo en su salida.

Para actualizar Graphify: cambiar la versión, regenerar el lockfile con uv, verificar extracción, consultas, wiki, exclusiones y eliminación de símbolos obsoletos. Su formato de comunidades y sus heurísticas no se tratan como API estable. `.graphifyignore` y `.gitignore` excluyen recursos y entregas; los documentos de diseño se leen desde este índice y el plan, sin extracción semántica de pago.

Plan de producto: [EVOLUTION_PLAN_ES.md](EVOLUTION_PLAN_ES.md). Esta entrega añade navegación de desarrollo y planificación; no cambia el ejecutable instalado.
