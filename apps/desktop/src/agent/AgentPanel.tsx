import { useCallback, useEffect, useRef, useState } from "react";
import { currentLocale, t } from "../../../../packages/i18n";
import { base64, native } from "../backend";
import { useEditor } from "../store";
import type { EditorSession } from "../workspace/useEditorSession";
import type { ProjectCommands } from "../workspace/useProjectCommands";
import { AgentConnections } from "./AgentConnections";
import {
  listChats,
  newChat,
  appendChatEntry,
  type Chat,
  type ChatEntry,
} from "./history";
import { runTurn, type Review } from "./run-turn";
import {
  getAgentStatus,
  installAgent,
  listConnections,
  uninstallAgent,
  type Connection,
} from "./transport";
import "./agent.css";

type Props = { projectId: string; visible: boolean; hide: () => void } & Pick<
  ProjectCommands,
  "renderImage"
> &
  Pick<EditorSession, "cameraRef">;
export default function AgentPanel({
  projectId,
  visible,
  hide,
  renderImage,
  cameraRef,
}: Props) {
  const [page, setPage] = useState<"chat" | "history" | "settings">("chat");
  const [status, setStatus] = useState<{
    installed: boolean;
    installable: boolean;
  }>();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [provider, setProvider] = useState("");
  const [sharedWith, setSharedWith] = useState("");
  const selectedProvider = connections.find(
    (c) => c.kind === "provider" && c.id === provider,
  );
  const destination = selectedProvider
    ? JSON.stringify([
        selectedProvider.id,
        selectedProvider.endpoint,
        selectedProvider.model,
      ])
    : "";
  const shareNotebook=!!destination && sharedWith==="notebook:"+destination;
  const shareBudget = !!destination && sharedWith === destination;
  useEffect(() => {
    if (!visible) setSharedWith("");
  }, [visible]);
  const [serverIds, setServerIds] = useState<string[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [chat, setChat] = useState(() => newChat(projectId));
  const active = useRef(chat);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState("");
  const [image, setImage] = useState<string>();
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [review, setReview] = useState<Review>();
  const resolveReview = useRef<((accepted: boolean) => void) | undefined>(
    undefined,
  );
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const log = useRef<HTMLDivElement>(null);
  const showError = useCallback((e: unknown) => {
    if (alive.current) setError(e instanceof Error ? e.message : String(e));
  }, []);
  const refresh = useCallback(async () => {
    const next = await getAgentStatus();
    const available = next.installed ? await listConnections() : [];
    if (!alive.current) return;
    setStatus(next);
    setConnections(available);
    setProvider((id) =>
      available.some((c) => c.kind === "provider" && c.id === id)
        ? id
        : (available.find((c) => c.kind === "provider")?.id ?? ""),
    );
    setServerIds((ids) =>
      ids.filter((id) =>
        available.some((c) => c.kind === "mcp" && c.id === id),
      ),
    );
  }, []);
  useEffect(() => {
    let canceled = false;
    alive.current = true;
    void refresh().catch((e) => {
      if (!canceled) {
        setStatus({ installed: false, installable: false });
        if (native) showError(e);
      }
    });
    void listChats(projectId)
      .then((items) => {
        if (canceled) return;
        setChats(items);
        if (items[0]) {
          active.current = items[0];
          setChat(items[0]);
        }
      })
      .catch(showError)
      .finally(() => {
        if (!canceled) setReady(true);
      });
    return () => {
      canceled = true;
      alive.current = false;
      controller.current?.abort();
    };
  }, [projectId, refresh, showError]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat, review, page]);
  function append(entry: ChatEntry) {
    const previous = active.current;
    const updated = {
      ...previous,
      title:
        previous.title ||
        (entry.role === "user" ? entry.text.slice(0, 72) : ""),
      updated: Date.now(),
      entries: [...previous.entries, entry],
    };
    active.current = updated;
    if (alive.current) {
      setChat(updated);
      setChats((items) => [
        updated,
        ...items.filter((c) => c.id !== updated.id),
      ]);
    }
    void appendChatEntry(updated, entry).catch(showError);
  }
  function choose(item: Chat) {
    setSharedWith("");
    active.current = item;
    setChat(item);
    setDraft("");
    setImage(undefined);
    setError("");
    setPage("chat");
  }
  function ask(item: Review, signal: AbortSignal) {
    signal.throwIfAborted();
    return new Promise<boolean>((resolve, reject) => {
      function finish(accepted: boolean) {
        signal.removeEventListener("abort", abort);
        resolveReview.current = undefined;
        if (alive.current) setReview(undefined);
        resolve(accepted);
      }
      function abort() {
        resolveReview.current = undefined;
        if (alive.current) setReview(undefined);
        reject(signal.reason);
      }
      resolveReview.current = finish;
      signal.addEventListener("abort", abort, { once: true });
      setReview(item);
    });
  }
  async function send() {
    const prompt = draft.trim();
    if (!prompt || !provider || !ready || controller.current || capturing)
      return;
    const previous = active.current.entries;
    const job = new AbortController();
    controller.current = job;
    setWorking(true);
    setError("");
    setDraft("");
    setImage(undefined);
    const budgetRecipient =
      shareBudget && selectedProvider
        ? { endpoint: selectedProvider.endpoint, model: selectedProvider.model }
        : undefined;
    const notebookRecipient = shareNotebook && selectedProvider ? {endpoint:selectedProvider.endpoint,model:selectedProvider.model} : undefined;
    const record=(entry:ChatEntry)=>append(budgetRecipient ? {...entry,budgetOnly:true} : notebookRecipient ? {...entry,notebookOnly:true} : entry);
    setSharedWith("");
    record({ role: "user", text: prompt });
    try {
      const answer = await runTurn({
        projectId,
        viewportCamera: cameraRef.current,
        budgetRecipient,
        notebookRecipient,
        onBudgetRead: (budgetEvidence) =>
          record({
            role: "event",
            text: t("Importes del proyecto"),
            budgetEvidence,
          }),
        provider,
        servers: connections.filter(
          (c) => c.kind === "mcp" && serverIds.includes(c.id),
        ),
        history: previous,
        prompt,
        image,
        signal: job.signal,
        review: (item) => ask(item, job.signal),
        event: (text, outcome) => record({ role: "event", text, outcome }),
      });
      job.signal.throwIfAborted();
      record({ role: "assistant", text: answer });
    } catch (e) {
      record({
        role: "event",
        text: job.signal.aborted
          ? t("Solicitud cancelada.")
          : e instanceof Error
            ? e.message
            : String(e),
      });
    } finally {
      controller.current = null;
      if (alive.current) {
        setWorking(false);
        setReview(undefined);
      }
    }
  }
  async function capture() {
    const doc = useEditor.getState().document;
    if (!doc || doc.id !== projectId) return;
    setCapturing(true);
    setError("");
    try {
      const bytes = await renderImage(
        { ...doc, camera: cameraRef.current ?? doc.camera },
        640,
        360,
      );
      if (alive.current && useEditor.getState().document?.id === projectId)
        setImage("data:image/png;base64," + base64(bytes));
    } catch (e) {
      showError(e);
    } finally {
      if (alive.current) setCapturing(false);
    }
  }
  async function install(remove = false) {
    setInstalling(true);
    setError("");
    try {
      if (remove) await uninstallAgent();
      else await installAgent();
      await refresh();
      if (alive.current) {
        setConfirmRemoval(false);
        setPage("settings");
      }
    } catch (e) {
      showError(e);
    } finally {
      if (alive.current) setInstalling(false);
    }
  }
  return (
    <aside className="agent-panel" aria-label={t("Agente de proyecto")}>
      <header className="agent-header">
        <strong>{t("Agente de proyecto")}</strong>
        <button
          title={t("Ocultar agente")}
          aria-label={t("Ocultar agente")}
          onClick={() => {
            setSharedWith("");
            hide();
          }}
        >
          ×
        </button>
      </header>
      <div className="agent-nav">
        <button
          disabled={working || capturing || !ready}
          onClick={() => choose(newChat(projectId))}
        >
          {t("Nuevo chat")}
        </button>
        <button
          disabled={working || capturing}
          aria-pressed={page === "history"}
          onClick={() => {
            setSharedWith("");
            setPage(page === "history" ? "chat" : "history");
          }}
        >
          {t("Historial de chats")}
        </button>
        <button
          disabled={working || capturing}
          aria-pressed={page === "settings"}
          onClick={() => {
            setSharedWith("");
            setPage(page === "settings" ? "chat" : "settings");
          }}
        >
          {t("Conexiones")}
        </button>
      </div>
      {error && (
        <p className="agent-error" role="alert">
          {error}
        </p>
      )}
      {page === "history" ? (
        <div className="agent-scroll agent-list">
          {chats.length === 0 && (
            <p>{t("Todavía no hay chats en este proyecto.")}</p>
          )}
          {chats.map((c) => (
            <button key={c.id} onClick={() => choose(c)}>
              {c.title}
              <small>{new Date(c.updated).toLocaleString()}</small>
            </button>
          ))}
        </div>
      ) : page === "settings" && status?.installed ? (
        <div className="agent-scroll">
          <AgentConnections connections={connections} refresh={refresh} />
          <button
            disabled={installing}
            onClick={() =>
              confirmRemoval ? void install(true) : setConfirmRemoval(true)
            }
          >
            {confirmRemoval
              ? t("Confirmar desinstalación")
              : t("Desinstalar complemento")}
          </button>
        </div>
      ) : (
        <>
          <div
            ref={log}
            className="agent-scroll agent-log"
            role="log"
            aria-live="polite"
          >
            {chat.entries.length === 0 && (
              <p className="agent-intro">
                {t(
                  "Pide una estancia amueblada o un cambio de luz, cámara o material. Podrás revisar y editar el resultado.",
                )}
              </p>
            )}
            {chat.entries.map((entry, i) => (
              <div key={i} className={"agent-entry " + entry.role}>
                {entry.text}
                {entry.budgetEvidence && (
                  <div className="agent-budget-evidence">
                    {entry.budgetEvidence.proposals.map((p, index) => (
                      <div key={index}>
                        <span>{p.label}</span>
                        <strong>
                          {new Intl.NumberFormat(currentLocale(), {
                            style: "currency",
                            currency: p.currency,
                          }).format(p.total)}
                        </strong>
                        {p.unpriced > 0 && (
                          <small>{t("Sin precio: {0}", [p.unpriced])}</small>
                        )}
                      </div>
                    ))}
                    {typeof entry.budgetEvidence.difference === "number" && (
                      <div>
                        <span>{t("Diferencia")}</span>
                        <strong>
                          {new Intl.NumberFormat(currentLocale(), {
                            style: "currency",
                            currency:
                              entry.budgetEvidence.proposals[0].currency,
                            signDisplay: "exceptZero",
                          }).format(entry.budgetEvidence.difference)}
                        </strong>
                      </div>
                    )}
                    <small>
                      {t("Totales con impuestos de las partidas con precio.")}
                    </small>
                  </div>
                )}
                {entry.notebookOnly && entry.role === "assistant" && (
                  <small className="agent-budget-note">{t("Para volver a consultar estos textos, comparte el cuaderno en otro envío.")}</small>
                )}
                {entry.budgetOnly && entry.role === "assistant" && (
                  <small className="agent-budget-note">
                    {t(
                      "Para volver a consultar estas cifras, activa el presupuesto en otro envío.",
                    )}
                  </small>
                )}
              </div>
            ))}
            {review && (
              <section className="agent-review">
                <strong>{review.title}</strong>
                <details>
                  <summary>{t("Ver detalles")}</summary>
                  <pre>{review.detail}</pre>
                </details>
                <div className="agent-actions">
                  <button
                    className="primary"
                    onClick={() => resolveReview.current?.(true)}
                  >
                    {review.kind === "edit"
                      ? t("Aplicar cambios")
                      : t("Autorizar llamada")}
                  </button>
                  <button onClick={() => resolveReview.current?.(false)}>
                    {t("Descartar")}
                  </button>
                </div>
              </section>
            )}
          </div>
          {status?.installed ? (
            <form
              className="agent-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              {provider ? (
                <label>
                  {t("Proveedor de IA")}
                  <select
                    disabled={working}
                    value={provider}
                    onChange={(e) => {
                      setProvider(e.target.value);
                      setSharedWith("");
                    }}
                  >
                    {connections
                      .filter((c) => c.kind === "provider")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <button type="button" onClick={() => setPage("settings")}>
                  {t("Añadir proveedor de IA")}
                </button>
              )}
              {selectedProvider && (
                <div>
                  <label className="agent-check">
                    <input
                      type="checkbox"
                      checked={shareBudget}
                      disabled={working}
                      onChange={(e) =>
                        setSharedWith(e.target.checked ? destination : "")
                      }
                    />
                    {t("Compartir presupuesto en este envío")}
                  </label>
                  <label className="agent-check"><input type="checkbox" checked={shareNotebook} disabled={working} onChange={e=>setSharedWith(e.target.checked ? "notebook:"+destination : "")}/>{t("Compartir textos del cuaderno en este envío")}</label>
                  {shareNotebook && <small>{t("El proveedor {0} podrá leer los escritos y proponer cambios en el cuaderno.",[selectedProvider.name])}</small>}
                  {shareBudget && (
                    <small>
                      {t(
                        "Consulta de solo lectura para {0} ({1}). MCP queda en pausa durante este envío.",
                        [
                          selectedProvider.name,
                          new URL(selectedProvider.endpoint).host,
                        ],
                      )}
                    </small>
                  )}
                </div>
              )}
              {connections.some((c) => c.kind === "mcp") && (
                <details>
                  <summary>{t("Herramientas MCP")}</summary>
                  {connections
                    .filter((c) => c.kind === "mcp")
                    .map((c) => (
                      <label className="agent-check" key={c.id}>
                        <input
                          disabled={working}
                          type="checkbox"
                          checked={serverIds.includes(c.id)}
                          onChange={(e) =>
                            setServerIds((ids) =>
                              e.target.checked
                                ? [...ids, c.id]
                                : ids.filter((id) => id !== c.id),
                            )
                          }
                        />
                        {c.name}
                      </label>
                    ))}
                </details>
              )}
              {image && (
                <div className="agent-attachment">
                  <img src={image} alt={t("Vista adjunta")} />
                  <button type="button" onClick={() => setImage(undefined)}>
                    {t("Quitar vista")}
                  </button>
                </div>
              )}
              <textarea
                aria-label={t("Mensaje para el agente")}
                placeholder={t("Mensaje para el agente")}
                maxLength={16000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <div className="agent-actions">
                <button
                  type="button"
                  disabled={working || capturing}
                  onClick={() => void capture()}
                >
                  {t("Adjuntar vista")}
                </button>
                {working ? (
                  <button
                    type="button"
                    onClick={() => controller.current?.abort()}
                  >
                    {t("Cancelar")}
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="primary"
                    disabled={!provider || !ready || !draft.trim() || capturing}
                  >
                    {t("Enviar mensaje")}
                  </button>
                )}
              </div>
            </form>
          ) : (
            status && (
              <div className="agent-composer">
                <p>
                  {status.installable
                    ? t(
                        "Instala el complemento de agente para conectar tu proveedor.",
                      )
                    : t(
                        "El complemento de agente está disponible en la aplicación de escritorio.",
                      )}
                </p>
                {status.installable && (
                  <button disabled={installing} onClick={() => void install()}>
                    {t("Instalar complemento")}
                  </button>
                )}
              </div>
            )
          )}
        </>
      )}
    </aside>
  );
}
