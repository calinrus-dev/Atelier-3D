# Plan de consolidación · 0.5

25/09/2026. Entrada: análisis adjunto de la versión 0.4.1, contrastado con el código. La valoración «9/10» no es una prueba; los avisos de bundle siguen existiendo.

1. Registrar una base local en Git antes de editar. Excluir binarios, proyectos de usuario, capturas, certificados y Selector Starly. No publicar ni inventar etiquetas históricas.
2. Separar funciones reales de App: inspector de escena, arquitectura, iluminación y recorridos en componentes/módulos con contratos explícitos. Mantener el mismo store, historial y guardado.
3. Añadir BVH sin alterar los índices originales, para selección y consultas espaciales. Mantener broad phase y comprobar los huecos de mallas fusionadas; probar matrices rotadas/no uniformes y colisiones al caminar.
4. Modelar huecos rectangulares con segmentos de pared; conservar parámetros, materiales e identidades. Probar rayos, paso por puertas, ventanas, dimensiones inválidas y serialización.
5. Generar instalador NSIS, con configuración reproducible. La firma requiere un certificado del titular; un instalador sin firma se identificará como tal. No instalar certificados ni adquirir servicios.
6. Validar TypeScript, lint, lógica, Rust, interfaz de escritorio y publicación. Entregar ejecutable, ejemplo portable y vídeo real con informe que distinga pruebas automáticas de hardware físico.

El estado de ejecución y las limitaciones se registran en STATUS.md y QA_REPORT.md; este documento es un plan, no una declaración de funciones terminadas.

## Aplicación en 0.5

- Base 0.4.1 registrada en Git local; no se ha publicado ningún repositorio.
- Inspector, controles de piso, huecos, luces, recorridos y componentes del marco extraídos. App conserva todavía coordinación y otras interfaces; su descomposición completa continúa pendiente.
- BVH integrado en selección y comprobaciones geométricas. Se conserva broad phase para descartar pares y se prueban huecos de mallas fusionadas, contención y cápsula de navegación.
- Huecos rectangulares construidos como segmentos de pared, con marco/vidrio y parámetros persistentes. No incluye hojas de puertas animadas ni huecos curvos.
- NSIS configurado y compilado. Firma y ensayo de instalación limpia pendientes; no se marcan como realizados.
- Ejemplo de cinco estancias, edición y exportaciones reales; resultados exactos y comandos en QA_REPORT.md.
