// Genera documentación de desarrollo, nunca contenido de la aplicación.
import { writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { plan } from "../docs/plan-1.0/plan-data.mjs";

const root = new URL("../", import.meta.url);
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const p = (text) => `<p>${escape(text)}</p>`;
const link = (label, url) =>
  `<a href="${escape(url)}" target="_blank" rel="noreferrer">${escape(label)}</a>`;
const section = (id, title, body) =>
  `<section id="${id}" aria-labelledby="heading-${id}"><h2 id="heading-${id}">${title}</h2>${body}</section>`;
const paras = (items) => items.map(p).join("");
const sourcePath = (path) => path.replace(/:\d+$/, "");
const taskMap = new Map(plan.tasks.map((t) => [t.id, t]));
if (taskMap.size !== plan.tasks.length)
  throw new Error("IDs de tareas duplicados");
const visited = new Set();
function visit(id, parents = []) {
  if (parents.includes(id))
    throw new Error(`Dependencia circular: ${[...parents, id]}`);
  if (!taskMap.has(id)) throw new Error(`Dependencia desconocida: ${id}`);
  if (visited.has(id)) return;
  const task = taskMap.get(id);
  if (!plan.phases.some((phase) => phase.id === task.phase))
    throw new Error(`Fase inválida: ${task.phase}`);
  task.depends.forEach((dep) => visit(dep, [...parents, id]));
  visited.add(id);
}
plan.tasks.forEach((t) => visit(t.id));
for (const feature of plan.requestedFeatures) {
  if (!taskMap.has(feature.task))
    throw new Error(`Función sin tarea: ${feature.name}`);
}
for (const item of plan.audit) {
  for (const path of item.code) await access(new URL(sourcePath(path), root));
  for (const id of item.next.split(", "))
    if (!taskMap.has(id)) throw new Error(`Seguimiento inexistente: ${id}`);
}

const md =
  [
    `# ${plan.title}`,
    "**Revisión posterior de cierre:** [Qué falta para instalar y distribuir la 1.0](CIERRE_1_0_ES.md). Este documento conserva la propuesta y auditoría de base; el estado actualizado de las 48 tareas está en [RELEASE_1_0_PROGRESS.json](RELEASE_1_0_PROGRESS.json).",
    `${plan.date}. Base auditada: **${plan.base}**. Plan propuesto; no cambia el estado de implementación de la 0.9.5.`,
    "[Abrir la vista navegable](plan-1.0/index.html) · [Estado de producto](STATUS.md) · [Informe de pruebas](QA_REPORT.md)",
    plan.summary,
    "## 1. Método y evidencia",
    ...plan.method,
    ...plan.evidence.map((e) => `- **${e.name}:** ${e.detail}`),
    "## Seis funciones concretas: revisión de cobertura",
    "Ampliación solicitada el 26/09/2026. Se ha leído el nuevo adjunto completo y se distingue su texto de esta petición concreta. La lista siguiente corrige omisiones del plan: varias ideas estaban descritas solo parcialmente y AR móvil estaba pospuesta. Aquí se explicitan entregables; no se implementan funciones por modificar el plan.",
    ...plan.requestedFeatures.flatMap((f) => [
      `### ${f.name} · ${f.task}`,
      `**Antes en el plan/app:** ${f.before}`,
      `**Ahora en el alcance 1.0:** ${f.now}`,
      `**Criterio y límites:** ${f.boundary}`,
      ...(f.sources.length
        ? [
            `Fuentes: ${f.sources.map(([name, url]) => `[${name}](${url})`).join(" · ")}.`,
          ]
        : []),
    ]),
    "## 2. Qué está hecho y qué falta",
    ...plan.audit.flatMap((a) => [
      `### ${a.id} · ${a.area}`,
      `**Estado: ${a.state}.** ${a.finding}`,
      `Evidencia y límite: ${a.evidence}`,
      `Código/evidencia: ${a.code.map((path) => `[${path}](../${sourcePath(path)})`).join(", ")}. Siguiente trabajo: **${a.next}**.`,
    ]),
    "## 3. Investigación y aplicación a Atelier",
    "No hay una herramienta que convenga copiar completa. Se toma el mecanismo útil para cada tarea y se adapta al documento y a la interfaz de Atelier. No se comparan precios ni se presupone que un formato conserva toda la semántica del programa de origen.",
    ...plan.research.flatMap((r) => [
      `### ${r.tool}`,
      r.lesson,
      `**Añadir a Atelier:** ${r.add}`,
      `**Límite de la comparación:** ${r.avoid}`,
      `Fuentes oficiales: ${r.sources.map(([title, url]) => `[${title}](${url})`).join(" · ")}.`,
    ]),
    "## 4. Decisiones de arquitectura y producto",
    ...plan.decisions.flatMap((d) => [`### ${d.title}`, d.text]),
    "## 5. Hitos, dependencias y backlog",
    "**P0:** base o recorrido crítico; su fallo bloquea las etapas dependientes. **P1:** alcance funcional propuesto para la 1.0, después de estabilizar P0. Ambos requieren aceptación antes del cierre, salvo decisión condicional explícita. Todo este backlog está pendiente: «situación actual» describe lo que se aprovecha, no la finalización de la tarea.",
    "**Tamaño relativo:** S acotado; M varios componentes; L documento/editor/runtime; XL investigación y varias iteraciones. No son días ni compromisos de calendario.",
    ...plan.phases.flatMap((phase) => [
      `### ${phase.id} · ${phase.name}`,
      `**Depende de:** ${phase.depends}. **Salida:** ${phase.exit}`,
      ...plan.tasks
        .filter((t) => t.phase === phase.id)
        .flatMap((t) => [
          `#### ${t.id} · ${t.title} · ${t.priority} / ${t.size}`,
          `**Situación actual:** ${t.current}`,
          `**Implementar:** ${t.change}`,
          `**Aceptación:** ${t.acceptance}`,
          `**Dependencias:** ${t.depends.join(", ") || "Inicio"}.${t.condition ? ` **Condición:** ${t.condition}` : ""}`,
        ]),
    ]),
    "## 6. Herramientas y bibliotecas a evaluar",
    "Ninguna dependencia se instala como consecuencia de este análisis. Antes de incorporarla: licencia y redistribución, mantenimiento, tamaño, ejecución offline, compatibilidad CSP/WASM y prueba con el fixture. Preferir lo ya incluido cuando resuelva el problema.",
    ...plan.tools.flatMap((t) => [
      `### ${t.name}`,
      t.use,
      `**Límite:** ${t.limit}`,
      `Fuente: [${t.name}](${t.url})${t.extra ? ` · [Furniture Kit](${t.extra})` : ""}.`,
    ]),
    "## 7. Detalles de uso que forman parte de la aceptación",
    ...plan.fineDetails.map(([title, text]) => `- **${title}:** ${text}`),
    "## 8. Validación de la 1.0",
    ...plan.validation.flatMap((v) => [`### ${v.title}`, v.text]),
    "## 9. Alcance y requisitos anteriores",
    ...plan.scope.flatMap((s) => [`### ${s.title}`, s.text]),
    "## 10. Orden de ejecución y cierre",
    ...plan.ordering.map((s, i) => `${i + 1}. ${s}`),
    "## Mantenimiento de este documento",
    "Fuente estructurada: `docs/plan-1.0/plan-data.mjs`. Generación: `node scripts/build-plan-1.0.mjs`. Produce este Markdown y `docs/plan-1.0/index.html`, sin red ni dependencias adicionales. Actualizar cada tarea con evidencia al implementarla; no sobrescribir retrospectivamente los informes de versiones anteriores.",
    "Referencias de continuidad: [plan 0.9.5](RELEASE_0_9_5_PLAN_ES.md), [arquitectura y recorrido](APARTMENT_VR_PLAN_ES.md), [interoperabilidad](INTEROPERABILITY_ES.md), [decisiones anteriores](DECISIONS.md).",
  ].join("\n\n") + "\n";

const navItems = [
  ["overview", "Conclusiones"],
  ["requested", "Las seis funciones"],
  ["audit", "Estado real"],
  ["research", "Referencias"],
  ["decisions", "Decisiones"],
  ["roadmap", "Plan de trabajo"],
  ["tools", "Herramientas"],
  ["details", "Detalles de uso"],
  ["validation", "Validación"],
  ["scope", "Alcance"],
  ["order", "Por dónde empezar"],
];
const content = [
  section(
    "closure-audit",
    "Revisión de cierre actualizada",
    p("Esta vista conserva el plan original de 0.9.5. La implementación y la entrega posteriores se consultan en la verificación actual; estas cifras históricas no describen la versión instalada.") +
      link("Verificación de la entrega 1.0", "../VERIFICACION_ENTREGA_1_0_ES.md") +
      " · " + link("Estado de las 48 tareas", "../RELEASE_1_0_PROGRESS.json"),
  ),
  section(
    "overview",
    "Una base real; continuidad por cerrar",
    p(plan.summary) +
      `<div class="facts"><div><strong>${plan.audit.length}</strong><span>áreas auditadas</span></div><div><strong>${plan.research.length}</strong><span>herramientas investigadas</span></div><div><strong>${plan.tasks.length}</strong><span>tareas propuestas</span></div><div><strong>76/76</strong><span>tests TS repetidos</span></div></div>` +
      p(
        "Estas cifras describen el análisis. No son un porcentaje de producto terminado.",
      ) +
      plan.evidence
        .map(
          (e) =>
            `<div class="evidence"><h3>${escape(e.name)}</h3>${p(e.detail)}</div>`,
        )
        .join("") +
      `<details><summary>Método y límites de la revisión</summary>${paras(plan.method)}</details>`,
  ),
  section(
    "requested",
    "Las seis funciones, con alcance explícito",
    p(
      "Revisión de cobertura del 26/09/2026. Foto HD, cortina, cotas/pasos, calco PDF, secciones rellenas y AR de piezas quedan dentro de la 1.0 propuesta. Varias estaban apuntadas parcialmente; AR móvil estaba pospuesta. Esta ampliación actualiza el plan, no el código de producto.",
    ) +
      plan.requestedFeatures
        .map(
          (f) =>
            `<article class="feature-row"><h3>${escape(f.name)} · <a href="#task-${f.task}" data-task-link="${f.task}">${f.task}</a></h3><p><strong>Antes.</strong> ${escape(f.before)}</p><p><strong>Ahora.</strong> ${escape(f.now)}</p><details><summary>Criterio, límites y fuentes</summary>${p(f.boundary)}${f.sources.length ? `<div class="sources">${f.sources.map(([name, url]) => link(name, url)).join(" · ")}</div>` : ""}</details></article>`,
        )
        .join(""),
  ),
  section(
    "audit",
    "Estado real de la 0.9.5",
    p(
      "Se distingue la función que ya existe de lo que todavía necesita desarrollo o una prueba específica.",
    ) +
      plan.audit
        .map(
          (a) =>
            `<article class="audit-row"><div class="row-heading"><h3>${escape(a.id)} · ${escape(a.area)}</h3><span class="badge">${escape(a.state)}</span></div>${p(a.finding)}<details><summary>Evidencia, código y siguiente paso</summary>${p(a.evidence)}<div class="sources">${a.code.map((path) => link(path, "../../" + sourcePath(path))).join(" · ")}</div><p>Siguiente trabajo: ${a.next
              .split(", ")
              .map(
                (id) =>
                  `<a href="#task-${id}" data-task-link="${id}">${id}</a>`,
              )
              .join(", ")}.</p></details></article>`,
        )
        .join(""),
  ),
  section(
    "research",
    "Qué tomar de cada herramienta",
    p(
      "Investigación documental en fuentes oficiales. Las aplicaciones de estas ideas a Atelier son propuestas, no integraciones existentes.",
    ) +
      plan.research
        .map(
          (r) =>
            `<article class="research-row"><h3>${escape(r.tool)}</h3>${p(r.lesson)}<p><strong>En Atelier.</strong> ${escape(r.add)}</p><details><summary>Límite y fuentes</summary>${p(r.avoid)}<div class="sources">${r.sources.map(([name, url]) => link(name, url)).join(" · ")}</div></details></article>`,
        )
        .join(""),
  ),
  section(
    "decisions",
    "Decisiones que ordenan el desarrollo",
    plan.decisions
      .map((d) => `<article><h3>${escape(d.title)}</h3>${p(d.text)}</article>`)
      .join(""),
  ),
  section(
    "roadmap",
    "Plan de trabajo",
    p(
      "Todo el backlog está propuesto. P0 fija la base y los recorridos críticos; P1 completa el alcance de la 1.0. Las condiciones se resuelven antes del cierre. Los tamaños M/L/XL son relativos, sin calendario comprometido.",
    ) +
      `<div class="filters"><label>Buscar tarea<input id="search" type="search" placeholder="Paredes, reimportar, cámara…"></label><label>Prioridad<select id="priority"><option value="">Todas</option><option>P0</option><option>P1</option></select></label><label>Hito<select id="phase"><option value="">Todos</option>${plan.phases.map((ph) => `<option value="${ph.id}">${ph.id} · ${escape(ph.name)}</option>`).join("")}</select></label><button id="reset" type="button">Restablecer</button></div><p id="result-count" class="muted" role="status">${plan.tasks.length} tareas propuestas</p>` +
      plan.phases
        .map(
          (ph) =>
            `<div class="phase" data-phase-group="${ph.id}"><h3 class="phase-heading">${ph.id} · ${escape(ph.name)}</h3>${p(ph.exit)}<p class="muted">Dependencia de etapa: ${escape(ph.depends)}</p>${plan.tasks
              .filter((t) => t.phase === ph.id)
              .map(
                (t) =>
                  `<details class="task" id="task-${t.id}" data-task="${t.id}" data-phase="${t.phase}" data-priority="${t.priority}"><summary><span class="task-id">${t.id}</span><span class="task-title">${escape(t.title)}</span><span class="badge ${t.priority === "P0" ? "critical" : ""}">${t.priority} · ${t.size}</span></summary><div class="task-body"><p><strong>Situación actual.</strong> ${escape(t.current)}</p><p><strong>Implementar.</strong> ${escape(t.change)}</p><p class="acceptance"><strong>Se acepta cuando…</strong> ${escape(t.acceptance)}</p><p class="muted">Depende de: ${t.depends.map((id) => `<a href="#task-${id}" data-task-link="${id}">${id}</a>`).join(", ") || "Inicio"}.</p>${t.condition ? `<p class="condition"><strong>Condición.</strong> ${escape(t.condition)}</p>` : ""}</div></details>`,
              )
              .join("")}</div>`,
        )
        .join(""),
  ),
  section(
    "tools",
    "Herramientas a evaluar",
    p(
      "Reutilizar primero. Incorporar una biblioteca exige probar mantenimiento, licencia, redistribución, coste y compatibilidad offline; no se instala ninguna con este plan.",
    ) +
      plan.tools
        .map(
          (t) =>
            `<article><h3>${escape(t.name)}</h3>${p(t.use)}<p class="muted">${escape(t.limit)}</p><div class="sources">${link("Fuente oficial", t.url)}${t.extra ? " · " + link("Furniture Kit", t.extra) : ""}</div></article>`,
        )
        .join(""),
  ),
  section(
    "details",
    "Los detalles forman parte de la función",
    `<dl class="fine-details">${plan.fineDetails.map(([title, text]) => `<div><dt>${escape(title)}</dt><dd>${escape(text)}</dd></div>`).join("")}</dl>`,
  ),
  section(
    "validation",
    "Cómo se acepta la 1.0",
    p(
      "Los umbrales siguientes son objetivos propuestos que M0 debe fijar con hardware y fixtures. No son resultados medidos de la aplicación actual.",
    ) +
      plan.validation
        .map(
          (v) => `<article><h3>${escape(v.title)}</h3>${p(v.text)}</article>`,
        )
        .join(""),
  ),
  section(
    "scope",
    "Qué entra y qué queda después",
    plan.scope
      .map((s) => `<article><h3>${escape(s.title)}</h3>${p(s.text)}</article>`)
      .join(""),
  ),
  section(
    "order",
    "Orden de ejecución",
    `<ol class="order">${plan.ordering.map((s) => `<li>${escape(s)}</li>`).join("")}</ol>` +
      p(
        "Versión instalada: 0.9.5. Este plan no modifica la entrega ni acredita funciones nuevas.",
      ),
  ),
].join("");

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(plan.title)}</title>
<style>
:root{color-scheme:light;--bg:#f3f3ef;--surface:#fafaf7;--fg:#242b2e;--muted:#596367;--line:#cdd1cd;--accent:#245d81;--soft:#e6edf0;--warn:#6a5015}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#181c1e;--surface:#202628;--fg:#e1e6e6;--muted:#a9b6b9;--line:#3c464b;--accent:#90c8ed;--soft:#253a48;--warn:#e3c484}}
:root[data-theme=light]{color-scheme:light;--bg:#f3f3ef;--surface:#fafaf7;--fg:#242b2e;--muted:#596367;--line:#cdd1cd;--accent:#245d81;--soft:#e6edf0;--warn:#6a5015}
:root[data-theme=dark]{color-scheme:dark;--bg:#181c1e;--surface:#202628;--fg:#e1e6e6;--muted:#a9b6b9;--line:#3c464b;--accent:#90c8ed;--soft:#253a48;--warn:#e3c484}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:30px}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 'Segoe UI',system-ui,sans-serif}a{color:var(--accent);text-underline-offset:3px}a:hover{text-decoration-thickness:2px}button,input,select{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:4px;min-height:40px}button{padding:5px 12px;cursor:pointer}button:hover{border-color:var(--accent)}:focus-visible{outline:2px solid var(--accent);outline-offset:4px}input,select{padding:7px 9px;max-width:100%;width:100%}p{margin:10px 0 16px}h1,h2,h3{line-height:1.2;letter-spacing:-.025em}h1{font-size:44px;font-weight:650;margin:12px 0 16px}h2{font-size:29px;margin:0 0 22px}h3{font-size:19px;margin:0 0 10px}strong{font-weight:650}.shell{display:grid;grid-template-columns:220px minmax(0,1fr);max-width:1600px;margin:auto}aside{position:sticky;top:0;height:100vh;padding:34px 20px 20px 24px;border-right:1px solid var(--line);display:flex;flex-direction:column;overflow:auto}.brand{font-size:17px;font-weight:650;letter-spacing:.02em}.edition{font-size:13px;color:var(--muted);margin:6px 0 26px}nav{display:flex;flex-direction:column;gap:4px}nav a{font-size:14px;padding:7px 0;color:var(--muted);text-decoration:none}nav a:hover,nav a[aria-current=true]{color:var(--accent)}.aside-footer{margin-top:auto;padding-top:24px;font-size:12px;color:var(--muted)}main{padding:44px 54px 72px;max-width:1100px;min-width:0}header{padding-bottom:38px;border-bottom:1px solid var(--line);margin-bottom:42px}.eyebrow{font-size:13px;letter-spacing:.04em;color:var(--muted)}.lead{font-size:19px;max-width:780px}.header-actions{display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-size:14px;margin-top:22px}.muted{color:var(--muted);font-size:14px}section{padding-bottom:46px;margin-bottom:46px;border-bottom:1px solid var(--line)}section:last-child{border:0}.facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-block:1px solid var(--line);margin:28px 0 8px;padding:22px 0;gap:20px}.facts strong{display:block;font-size:30px;line-height:1.2;color:var(--accent)}.facts span{font-size:13px;color:var(--muted)}.evidence{display:grid;grid-template-columns:190px minmax(0,1fr);gap:20px;border-top:1px solid var(--line);padding-top:16px;margin-top:16px}.evidence h3{font-size:15px;padding-top:4px}.evidence p{margin-top:0}.audit-row,.research-row{padding:22px 0;border-bottom:1px solid var(--line)}.audit-row:last-child,.research-row:last-child{border:0}.row-heading{display:flex;align-items:baseline;gap:12px;justify-content:space-between}.badge{border:1px solid var(--line);border-radius:3px;color:var(--muted);font-size:12px;line-height:1.5;padding:2px 6px;white-space:nowrap}.critical{color:var(--accent);border-color:var(--accent)}details{margin:16px 0}summary{cursor:pointer;color:var(--accent);font-size:14px}details[open]>summary{margin-bottom:16px}.sources{font-size:13px;overflow-wrap:anywhere}.sources a{display:inline-block;margin-bottom:4px}article:not(.audit-row):not(.research-row){margin:28px 0}.filters{display:grid;grid-template-columns:minmax(180px,1.5fr) 100px minmax(160px,1fr) auto;align-items:end;gap:12px;padding:18px;background:var(--surface);border:1px solid var(--line);border-radius:4px;margin-top:24px}.filters label{font-size:12px;color:var(--muted)}.filters input,.filters select{font-size:14px;margin-top:4px;color:var(--fg)}.filters button{font-size:13px;white-space:nowrap}.phase{margin:36px 0}.phase-heading{font-size:23px;color:var(--accent)}.task{border-top:1px solid var(--line);margin:0}.task:last-child{border-bottom:1px solid var(--line)}.task summary{display:flex;align-items:center;gap:14px;padding:14px 0;list-style:none;color:var(--fg);font-size:15px}.task summary:before{content:'+';color:var(--accent);font-size:20px;min-width:14px}.task[open]>summary:before{content:'−'}.task[open]>summary{margin:0}.task-id{font:12px/1.5 ui-monospace,Consolas,monospace;color:var(--muted);min-width:28px}.task-title{flex:1;font-weight:600}.task-body{padding:0 0 16px 28px}.task-body p{font-size:15px}.acceptance{border-left:3px solid var(--accent);padding-left:14px}.condition{color:var(--warn);font-size:14px!important}.fine-details{margin:0}.fine-details>div{display:grid;grid-template-columns:180px minmax(0,1fr);gap:22px;border-top:1px solid var(--line);padding:17px 0}.fine-details dt{font-weight:650}.fine-details dd{margin:0}.order{padding-left:25px}.order li{padding:0 0 22px 8px}footer{font-size:13px;color:var(--muted)}[hidden]{display:none!important}.skip{position:absolute;left:10px;top:-70px;background:var(--surface);padding:8px;z-index:10}.skip:focus{top:10px}
@media(max-width:1100px){.shell{grid-template-columns:185px minmax(0,1fr)}main{padding:30px}.filters{grid-template-columns:1fr 100px}.row-heading{display:block}.row-heading .badge{display:inline-block;margin-bottom:6px}}
@media(max-width:760px){.shell{display:block}aside{position:static;height:auto;border-right:0;border-bottom:1px solid var(--line);padding:20px}.edition{margin-bottom:10px}nav{flex-direction:row;flex-wrap:wrap;gap:2px 15px}.aside-footer{display:none}main{padding:28px 20px}h1{font-size:36px}h2{font-size:25px}.facts{grid-template-columns:1fr 1fr}.evidence,.fine-details>div{grid-template-columns:1fr;gap:0}.task summary{gap:8px;flex-wrap:wrap}.task-title{min-width:150px}.task-body{padding-left:0}.filters{padding:12px}.sources{font-size:12px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{html{scroll-behavior:auto}body{background:white;color:#222;font-size:10pt}aside,.header-actions,.filters,#result-count,.skip{display:none!important}.shell{display:block}main{padding:0;max-width:none}section{margin:0 0 22pt;padding-bottom:16pt;break-before:auto}h1{font-size:28pt}h2{font-size:20pt}h3,.phase-heading{font-size:14pt}h2,h3,summary{break-after:avoid}p{orphans:3;widows:3}a{color:#214d6b}.task{break-inside:avoid}.task-body p{font-size:10pt}.facts strong{font-size:23pt}.muted,.sources{font-size:9pt}.phase[hidden],.task[hidden]{display:block!important}}
</style></head><body><a class="skip" href="#main">Ir al contenido</a><div class="shell"><aside><div class="brand">ATELIER 3D</div><div class="edition">Análisis y desarrollo · 1.0</div><nav aria-label="Secciones">${navItems.map(([id, name]) => `<a href="#${id}">${name}</a>`).join("")}</nav><div class="aside-footer">${escape(plan.date)}<br>Base ${escape(plan.base)}<br>Plan propuesto, no release.</div></aside><main id="main"><header><div class="eyebrow">REVISIÓN 0.9.5 → PLAN 1.0</div><h1>Plan de desarrollo 1.0</h1><p class="lead">Estado del repositorio, referencias de otras herramientas y trabajo necesario para una 1.0 verificable.</p><div class="header-actions"><button type="button" id="theme">Cambiar tema</button><button type="button" id="print">Imprimir / PDF</button><a href="../PLAN_1_0_ES.md">Documento completo</a><a href="../QA_REPORT.md">Evidencia 0.9.5</a></div></header>${content}<footer>Fuentes y límites junto a cada hallazgo. Vista local sin servicios externos. Generada desde plan-data.mjs mediante scripts/build-plan-1.0.mjs.</footer></main></div>
<script>
const search=document.getElementById('search'),priority=document.getElementById('priority'),phase=document.getElementById('phase');
const tasks=Array.from(document.querySelectorAll('.task')),groups=Array.from(document.querySelectorAll('.phase'));
const normalize=v=>v.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
function filter(){const terms=normalize(search.value).trim().split(/\\s+/).filter(Boolean);let count=0;tasks.forEach(task=>{const match=(!priority.value||task.dataset.priority===priority.value)&&(!phase.value||task.dataset.phase===phase.value)&&terms.every(t=>normalize(task.textContent).includes(t));task.hidden=!match;if(match)count++});groups.forEach(group=>group.hidden=!group.querySelector('.task:not([hidden])'));document.getElementById('result-count').textContent=count+' de '+tasks.length+' tareas propuestas';}
[search,priority,phase].forEach(el=>el.addEventListener('input',filter));
function reset(){search.value='';priority.value='';phase.value='';filter()}
document.getElementById('reset').addEventListener('click',reset);
function reveal(id){const el=document.getElementById('task-'+id);if(!el)return;reset();el.open=true;el.scrollIntoView({block:'start'});el.querySelector('summary').focus({preventScroll:true})}
document.querySelectorAll('[data-task-link]').forEach(el=>el.addEventListener('click',()=>reveal(el.dataset.taskLink)));
if(location.hash.startsWith('#task-'))reveal(location.hash.slice(6));
let printState=[];window.addEventListener('beforeprint',()=>{printState=Array.from(document.querySelectorAll('details')).map(el=>[el,el.open]);printState.forEach(([el])=>el.open=true)});window.addEventListener('afterprint',()=>printState.forEach(([el,open])=>el.open=open));document.getElementById('print').addEventListener('click',()=>window.print());
const themeButton=document.getElementById('theme');function themeLabel(){const dark=document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;themeButton.textContent=dark?'Tema claro':'Tema oscuro';themeButton.setAttribute('aria-label','Cambiar a '+(dark?'tema claro':'tema oscuro'));return dark}
try{const saved=localStorage.getItem('atelier-plan-theme');if(saved==='light'||saved==='dark')document.documentElement.dataset.theme=saved}catch{}
themeLabel();themeButton.addEventListener('click',()=>{const theme=themeLabel()?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('atelier-plan-theme',theme)}catch{}themeLabel()});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){e.preventDefault();search.scrollIntoView({block:'center'});search.focus()}});
const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',String(a.hash==='#'+entry.target.id)))}})},{rootMargin:'-5% 0px -75% 0px'});document.querySelectorAll('main section').forEach(s=>observer.observe(s));
</script></body></html>`;

await writeFile(new URL("docs/PLAN_1_0_ES.md", root), md, "utf8");
await writeFile(new URL("docs/plan-1.0/index.html", root), html, "utf8");
console.log(
  JSON.stringify(
    {
      markdown: fileURLToPath(new URL("docs/PLAN_1_0_ES.md", root)),
      html: fileURLToPath(new URL("docs/plan-1.0/index.html", root)),
      audit: plan.audit.length,
      references: plan.research.length,
      tasks: plan.tasks.length,
      phases: plan.phases.length,
    },
    null,
    2,
  ),
);
