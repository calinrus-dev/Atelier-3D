import { useState } from "react";
export function CreatorCredit() {
  const [revealed, setRevealed] = useState(false);
  return (
    <details className="creator-credit">
      <summary>Acerca de Atelier</summary>
      <small>Atelier 3D · 1.0</small>
      <button
        className="creator-signature"
        onClick={() => setRevealed((v) => !v)}
        aria-expanded={revealed}
      >
        Creado por Calin Rus
      </button>
      {revealed && (
        <address>
          <a href="mailto:callinrus12@gmail.com">callinrus12@gmail.com</a>
          <a href="tel:+34680910122">+34 680 910 122</a>
          <a
            href="https://github.com/calinrus-dev"
            target="_blank"
            rel="noreferrer"
          >
            github.com/calinrus-dev
          </a>
        </address>
      )}
    </details>
  );
}
