import { native } from "../../backend";
import type { Feedback } from "../useFeedback";

type Input = Pick<Feedback, "busy" | "notice">;

export function EditorStatus(props: Input) {
  const { busy, notice } = props;
  return (
    <footer className="statusbar">
      <span>
        {busy || notice || "Preparado"}
        {busy && <span className="spinner" />}
      </span>
      <span>
        {native
          ? "Proyecto local · SQLite"
          : "Modo de desarrollo · datos del navegador"}
      </span>
    </footer>
  );
}
