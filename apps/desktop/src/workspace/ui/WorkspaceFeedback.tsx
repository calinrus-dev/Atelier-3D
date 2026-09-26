import { t as uiText } from "../../../../../packages/i18n";
import type { Feedback } from "../useFeedback";
import type { WorkspaceVideo } from "../useWorkspaceVideo";
import type { Catalogs } from "../useCatalogs";
import type { EditorSession } from "../useEditorSession";

type Input = Pick<Feedback, "error" | "setError" | "busy" | "notice"> &
  Pick<WorkspaceVideo, "videoActive"> &
  Pick<Catalogs, "templateProgress"> &
  Pick<EditorSession, "page">;

export function WorkspaceFeedback({
  error,
  setError,
  busy,
  notice,
  videoActive,
  templateProgress,
  page,
}: Input) {
  return (
    <>
      {error && (
        <div role="alert" className="toast error">
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            aria-label={uiText("Cerrar error")}
          >
            ×
          </button>
        </div>
      )}
      {busy && !videoActive && (
        <div className="operation-progress" role="status">
          <span className="spinner" />
          <div>
            <strong>{busy}</strong>
            {templateProgress.total > 0 ? (
              <>
                <progress
                  value={templateProgress.done}
                  max={templateProgress.total}
                />
                <small>
                  {templateProgress.done} / {templateProgress.total}{" "}
                  {uiText("modelos")}
                </small>
              </>
            ) : (
              <progress aria-label={busy} />
            )}
          </div>
        </div>
      )}
      {notice && page === "home" && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
