import { useState } from "react";
import { t } from "../../../../packages/i18n";
import {
  deleteConnection,
  saveConnection,
  type Connection,
  type ConnectionInput,
} from "./transport";

type Draft = Omit<ConnectionInput, "id"> & { id?: string };
const empty = (): Draft => ({
  kind: "provider",
  name: "",
  endpoint: "",
  model: "",
});
interface Props {
  connections: Connection[];
  refresh: () => Promise<void>;
}
export function AgentConnections({ connections, refresh }: Props) {
  const [draft, setDraft] = useState<Draft>(empty);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [clearSecret, setClearSecret] = useState(false);
  const [remove, setRemove] = useState(false);
  function open(item?: Connection) {
    setDraft(
      item
        ? {
            id: item.id,
            kind: item.kind,
            name: item.name,
            endpoint: item.endpoint,
            model: item.model ?? "",
          }
        : empty(),
    );
    setError("");
    setClearSecret(false);
    setRemove(false);
  }
  async function submit(deleting = false) {
    setPending(true);
    setError("");
    try {
      if (deleting && draft.id) await deleteConnection(draft.id);
      else
        await saveConnection({
          id: draft.id ?? crypto.randomUUID(),
          kind: draft.kind,
          name: draft.name.trim(),
          endpoint: draft.endpoint.trim(),
          model: draft.kind === "provider" ? draft.model?.trim() : undefined,
          secret: clearSecret ? "" : draft.secret || undefined,
        });
      await refresh();
      open();
    } catch (e) {
      setError(String(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="agent-config">
      <strong>{t("Conexiones")}</strong>
      <div className="agent-list">
        {connections.map((item) => (
          <button
            key={item.id}
            disabled={pending}
            onClick={() => open(item)}
            aria-pressed={draft.id === item.id}
          >
            {item.name}
            <small>{item.kind === "mcp" ? "MCP" : item.model}</small>
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={pending}>
          <legend>
            {draft.id ? t("Editar conexión") : t("Nueva conexión")}
          </legend>
          <label>
            {t("Tipo")}
            <select
              value={draft.kind}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  kind: e.target.value as Connection["kind"],
                })
              }
            >
              <option value="provider">{t("Proveedor de IA")}</option>
              <option value="mcp">MCP · Streamable HTTP</option>
            </select>
          </label>
          <label>
            {t("Nombre")}
            <input
              required
              maxLength={100}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            {t("URL del servicio")}
            <input
              type="url"
              required
              placeholder={
                draft.kind === "mcp"
                  ? "https://…/mcp"
                  : "https://…/v1/chat/completions"
              }
              value={draft.endpoint}
              onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })}
            />
          </label>
          {draft.kind === "provider" && (
            <label>
              {t("Modelo")}
              <input
                required
                value={draft.model ?? ""}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </label>
          )}
          <label>
            {t("Clave API o token")}
            <input
              type="password"
              autoComplete="new-password"
              value={draft.secret ?? ""}
              disabled={clearSecret}
              placeholder={
                connections.find((c) => c.id === draft.id)?.hasSecret
                  ? "••••••••"
                  : ""
              }
              onChange={(e) => setDraft({ ...draft, secret: e.target.value })}
            />
          </label>
          {connections.find((c) => c.id === draft.id)?.hasSecret && (
            <label className="agent-check">
              <input
                type="checkbox"
                checked={clearSecret}
                onChange={(e) => setClearSecret(e.target.checked)}
              />
              {t("Quitar clave guardada")}
            </label>
          )}
          <div className="agent-actions">
            <button type="submit">{t("Guardar conexión")}</button>
            {draft.id && (
              <button type="button" onClick={() => open()}>
                {t("Nueva conexión")}
              </button>
            )}
          </div>
          {draft.id && (
            <button
              type="button"
              onClick={() => (remove ? void submit(true) : setRemove(true))}
            >
              {remove ? t("Confirmar eliminación") : t("Eliminar conexión")}
            </button>
          )}
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
