import { t as uiText } from "../../../packages/i18n";
import { createRoot } from "react-dom/client";
import { Component, type ReactNode } from "react";
import { App } from "./App";
import { LicenseGate } from "./LicenseGate";
import "../../../packages/ui/style.css";
import "../../../packages/ui/studio.css";
import "./workspace.css";
class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    return this.state.error ? (
      <main className="empty">
        <h1>{uiText("No se pudo mostrar la vista")}</h1>
        <p role="alert">{this.state.error}</p>
        <button onClick={() => location.reload()}>
          {uiText("Volver a abrir")}
        </button>
        <p>{uiText("El último proyecto guardado permanece en disco.")}</p>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <LicenseGate>
      <App />
    </LicenseGate>
  </Boundary>,
);
