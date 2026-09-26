import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import { APP_VERSION } from "../../../packages/document/version";
export function CreatorCredit() {
  const [revealed, setRevealed] = useState(false);
  return (
    <details className="creator-credit">
      <summary>{uiText("Acerca de Atelier")}</summary>
      <small>
        {uiText("Atelier 3D ·")} {APP_VERSION}
      </small>
      <button
        className="creator-signature"
        onClick={() => setRevealed((v) => !v)}
        aria-expanded={revealed}
      >
        {uiText("Creado por Calin Rus")}
      </button>
      {revealed && (
        <address>
          <a href="mailto:callinrus12@gmail.com">
            {uiText("callinrus12@gmail.com")}
          </a>
          <a href="tel:+34680910122">{uiText("+34 680 910 122")}</a>
          <a
            href="https://github.com/calinrus-dev"
            target="_blank"
            rel="noreferrer"
          >
            {uiText("github.com/calinrus-dev")}
          </a>
        </address>
      )}
    </details>
  );
}
