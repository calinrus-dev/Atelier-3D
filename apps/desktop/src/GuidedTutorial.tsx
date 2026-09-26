import { useEffect, useRef, useState } from "react";
import type { Project } from "../../../packages/document";
import { DialogBox } from "./EditorChrome";

const key = "atelier-tutorial-v1";
const steps = [
  {
    id: "room",
    title: "Crea una estancia",
    target: ".hierarchy",
    action: "Nueva estancia…",
    text: "Usa + en el gestor de la izquierda para crear una estancia. Elige ancho, fondo y altura en metros. También puedes importar una habitación desde ese menú.",
  },
  {
    id: "furniture",
    title: "Coloca un mueble",
    target: ".hierarchy",
    action: "Abrir catálogo",
    text: "Pulsa + junto a la estancia y elige Mueble del catálogo. Selecciona una pieza y haz clic sobre el suelo para colocarla. R gira la vista previa; Esc cancela.",
  },
  {
    id: "navigate",
    title: "Explora la escena",
    target: ".scene-viewport",
    action: "Centrar escena",
    text: "Arrastra con el botón derecho para girar. Mayús + arrastre derecho desplaza la cámara; la rueda acerca y aleja. Prueba a moverte sobre el visor. Puedes adaptar estos controles en Configuración.",
  },
  {
    id: "edit",
    title: "Edita una pieza",
    target: ".contextual-inspector",
    action: "Seleccionar un mueble",
    text: "Selecciona el mueble en el gestor o en el visor. Cambia su posición, giro, dimensiones o acabado en el inspector derecho. También puedes renombrarlo con doble clic en el gestor. Deshacer recupera el estado anterior.",
  },
  {
    id: "save",
    title: "Guarda el proyecto",
    target: ".top-actions",
    action: "Guardar proyecto",
    text: "Pon un nombre al proyecto en la barra superior y pulsa Guardar. Se conserva en este equipo y aparece en Proyectos. Las plantillas sirven para crear copias independientes.",
  },
  {
    id: "present",
    title: "Prueba la presentación",
    target: ".top-actions",
    action: "Presentar",
    text: "Presentar abre la escena con sus variantes publicadas. En Recorrer puedes caminar con ratón y teclado o con un mando. Vuelve al editor para continuar el tutorial.",
  },
  {
    id: "export",
    title: "Exporta un resultado",
    target: ".top-actions",
    action: "Abrir exportación",
    text: "Empieza con una imagen PNG. Vídeo permite preparar planos y recorridos; Web crea una presentación interactiva. Las salidas del escritorio quedan en Exportaciones, donde puedes verlas y guardar una copia para compartir.",
  },
] as const;
export type TutorialAction = (typeof steps)[number]["id"];
type Progress = {
  projectId?: string;
  step: number;
  done: string[];
  status: "paused" | "completed";
};
function readProgress(): Progress | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v &&
      Number.isInteger(v.step) &&
      v.step >= 0 &&
      v.step < steps.length &&
      Array.isArray(v.done)
      ? {
          step: v.step,
          done: v.done.filter((id: unknown) => steps.some((s) => s.id === id)),
          projectId: typeof v.projectId === "string" ? v.projectId : undefined,
          status: v.status === "completed" ? "completed" : "paused",
        }
      : null;
  } catch {
    return null;
  }
}
function writeProgress(value: Progress) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Tutorial remains usable if browser storage is full. */
  }
}

/** Checkpoints observe actual document/camera/output actions; opening a panel does not complete a task. */
export function GuidedTutorial({
  request,
  doc,
  saved,
  cameraDirty,
  busy,
  blocked,
  presenting,
  outputId,
  onStart,
  onAction,
}: {
  request: number;
  doc: Project | null;
  saved: Project | null;
  cameraDirty: boolean;
  busy: boolean;
  blocked: boolean;
  presenting: boolean;
  outputId?: string;
  onStart: (projectId?: string) => Promise<string>;
  onAction: (action: TutorialAction) => void;
}) {
  const [progress, setProgress] = useState<Progress>(
    () => readProgress() ?? { step: 0, done: [], status: "paused" },
  );
  const [mode, setMode] = useState<"welcome" | "tour" | "finished" | "closed">(
    () => (readProgress() ? "closed" : "welcome"),
  );
  const [navigationInput, setNavigationInput] = useState(0);
  const [minimized, setMinimized] = useState(false),
    [starting, setStarting] = useState(false),
    [error, setError] = useState("");
  const seenRequest = useRef(request),
    baseline = useRef({
      nodes: "",
      saved: null as Project | null,
      outputId: "",
    }),
    interacted = useRef(false);
  const step = steps[progress.step],
    active = mode === "tour" && doc?.id === progress.projectId;
  const complete = progress.done.includes(step.id);
  useEffect(() => {
    if (request === seenRequest.current) return;
    seenRequest.current = request;
    setError("");
    setMode("welcome");
  }, [request]);
  useEffect(() => {
    baseline.current = {
      nodes: JSON.stringify(doc?.nodes ?? []),
      saved,
      outputId: outputId ?? "",
    };
    interacted.current = false;
    // Baselines belong to the step, not subsequent document edits.
  }, [progress.step, progress.projectId, mode]);
  useEffect(() => {
    if (!active || complete || !doc) return;
    const furniture = doc.nodes.some(
      (n) =>
        !n.roomConfig &&
        !n.surfaceRole &&
        !n.referenceImage &&
        (n.catalogId ||
          doc.nodes.some((r) => r.id === n.parentId && r.roomConfig)),
    );
    const passed =
      step.id === "room"
        ? doc.nodes.some((n) => n.roomConfig || n.walkable)
        : step.id === "furniture"
          ? furniture
          : step.id === "edit"
            ? furniture && JSON.stringify(doc.nodes) !== baseline.current.nodes
            : step.id === "navigate"
              ? interacted.current && cameraDirty
              : step.id === "save"
                ? saved !== baseline.current.saved &&
                  saved === doc &&
                  !cameraDirty
                : step.id === "present"
                  ? presenting
                  : !!outputId && outputId !== baseline.current.outputId;
    if (passed)
      setProgress((p) => ({ ...p, done: [...new Set([...p.done, step.id])] }));
  }, [
    active,
    complete,
    doc,
    saved,
    cameraDirty,
    presenting,
    outputId,
    step.id,
    navigationInput,
  ]);
  useEffect(() => {
    if (!active || step.id !== "navigate") return;
    const observe = (e: Event) => {
      if (
        e.target instanceof Element &&
        e.target.closest(".scene-viewport") &&
        (!(e instanceof PointerEvent) || e.buttons)
      ) {
        interacted.current = true;
        setNavigationInput((n) => n + 1);
      }
    };
    document.addEventListener("pointermove", observe, true);
    document.addEventListener("wheel", observe, true);
    document.addEventListener("keydown", observe, true);
    return () => {
      document.removeEventListener("pointermove", observe, true);
      document.removeEventListener("wheel", observe, true);
      document.removeEventListener("keydown", observe, true);
    };
  }, [active, step.id]);
  useEffect(() => {
    if (!active || blocked || presenting || minimized) return;
    const element = document.querySelector(step.target);
    element?.classList.add("tutorial-highlight");
    return () => element?.classList.remove("tutorial-highlight");
  }, [active, step.target, blocked, presenting, minimized]);
  useEffect(() => {
    if (mode !== "welcome") writeProgress(progress);
  }, [progress, mode]);
  const pause = () => {
    writeProgress({ ...progress, status: "paused" });
    setMode("closed");
  };
  const start = async (resume: boolean) => {
    setStarting(true);
    setError("");
    try {
      const projectId = await onStart(resume ? progress.projectId : undefined);
      setProgress(
        resume
          ? { ...progress, projectId, status: "paused" }
          : { projectId, step: 0, done: [], status: "paused" },
      );
      setMinimized(false);
      setMode("tour");
    } catch (e) {
      setError(String(e));
    } finally {
      setStarting(false);
    }
  };
  const next = () => {
    if (progress.step < steps.length - 1)
      setProgress((p) => ({ ...p, step: p.step + 1 }));
    else {
      setProgress((p) => ({
        ...p,
        status: p.done.length === steps.length ? "completed" : "paused",
      }));
      setMode("finished");
    }
  };
  return (
    <>
      <DialogBox
        title="Primeros pasos"
        description="Practica con un proyecto independiente y los controles reales de Atelier."
        open={mode === "welcome"}
        onClose={() => {
          if (!starting) pause();
        }}
      >
        <div className="tutorial-welcome">
          <ol>
            <li>Crea una estancia y coloca un mueble.</li>
            <li>Navega y ajusta medidas o acabados.</li>
            <li>Guarda, presenta y exporta una imagen.</li>
          </ol>
          <p>
            Puedes detenerte en cualquier momento. El proyecto de práctica
            permanece en Proyectos y la guía se abre desde Ayuda.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            {progress.projectId && progress.status !== "completed" && (
              <button
                className="primary"
                disabled={starting || busy}
                onClick={() => void start(true)}
              >
                Continuar práctica
              </button>
            )}
            <button
              className={progress.projectId ? "" : "primary"}
              disabled={starting || busy}
              onClick={() => void start(false)}
            >
              {starting ? "Preparando…" : "Crear proyecto de práctica"}
            </button>
            <button disabled={starting} onClick={pause}>
              Ahora no
            </button>
          </div>
        </div>
      </DialogBox>
      {active && !blocked && !presenting && (
        <section
          className={`tutorial-coach ${minimized ? "minimized" : ""}`}
          role="region"
          aria-label="Tutorial guiado"
        >
          <header>
            <span>
              Primeros pasos · {progress.step + 1}/{steps.length}
            </span>
            <button
              title={minimized ? "Mostrar instrucciones" : "Minimizar tutorial"}
              aria-label={
                minimized ? "Mostrar instrucciones" : "Minimizar tutorial"
              }
              onClick={() => setMinimized((v) => !v)}
            >
              {minimized ? "+" : "−"}
            </button>
            <button
              aria-label="Pausar tutorial"
              title="Continuar después desde Ayuda"
              onClick={pause}
            >
              ×
            </button>
          </header>
          {!minimized && (
            <>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
              <p className="tutorial-check" role="status">
                {complete
                  ? "✓ Paso realizado"
                  : "Realiza la acción para completar este paso."}
              </p>
              <div className="row">
                <button disabled={busy} onClick={() => onAction(step.id)}>
                  {step.action}
                </button>
                <button
                  className="primary"
                  disabled={!complete || busy}
                  onClick={next}
                >
                  {progress.step === steps.length - 1
                    ? "Terminar"
                    : "Siguiente"}
                </button>
              </div>
              <footer>
                <button
                  disabled={!progress.step || busy}
                  onClick={() =>
                    setProgress((p) => ({ ...p, step: p.step - 1 }))
                  }
                >
                  Anterior
                </button>
                <button disabled={busy} onClick={next}>
                  Omitir este paso
                </button>
              </footer>
            </>
          )}
        </section>
      )}
      <DialogBox
        title={
          progress.done.length === steps.length
            ? "Práctica completada"
            : "Guía finalizada"
        }
        description={`${progress.done.length} de ${steps.length} acciones realizadas. El proyecto de práctica se conserva en Proyectos.`}
        open={mode === "finished"}
        onClose={() => setMode("closed")}
      >
        <ul className="tutorial-checklist">
          {steps.map((s) => (
            <li key={s.id}>
              {progress.done.includes(s.id) ? "✓" : "—"} {s.title}
            </li>
          ))}
        </ul>
        <p>
          Ayuda incluye los atajos configurables y permite repetir esta guía.
        </p>
        <button className="primary" onClick={() => setMode("closed")}>
          Continuar trabajando
        </button>
      </DialogBox>
    </>
  );
}
