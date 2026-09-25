import { Component, type ReactNode } from "react";

/** A graphics failure must never unmount the editor or its unsaved document. */
export class GraphicsBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { error: string }
> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="graphics-recovery" role="alert">
        <h3>La vista 3D se ha interrumpido</h3>
        <p>
          Tu proyecto y los cambios siguen abiertos. Puedes guardar o
          reconstruir la vista.
        </p>
        <button
          className="primary"
          onClick={() => this.setState({ error: "" })}
        >
          Reconstruir vista 3D
        </button>
        <details>
          <summary>Detalle del problema</summary>
          <p>{this.state.error}</p>
        </details>
      </div>
    );
  }
}
