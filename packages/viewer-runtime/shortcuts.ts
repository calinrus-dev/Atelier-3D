import { t as uiText } from "../i18n";
import { useSyncExternalStore } from "react";

export const commands = [
  ["save", uiText("Guardar"), uiText("Proyecto"), "Ctrl+S"],
  ["undo", uiText("Deshacer"), uiText("Proyecto"), "Ctrl+Z"],
  ["redo", uiText("Rehacer"), uiText("Proyecto"), "Ctrl+Y"],
  ["duplicate", uiText("Duplicar selección"), uiText("Edición"), "Ctrl+D"],
  ["delete", uiText("Eliminar selección"), uiText("Edición"), "Delete"],
  ["rename", uiText("Renombrar selección"), uiText("Edición"), "F2"],
  ["select", uiText("Seleccionar"), uiText("Edición"), "Q"],
  ["move", uiText("Mover pieza"), uiText("Edición"), "M"],
  ["rotate", uiText("Girar pieza"), uiText("Edición"), "R"],
  ["scale", uiText("Tamaño de pieza"), uiText("Edición"), "E"],
  ["frame", uiText("Centrar selección"), uiText("Cámara"), "F"],
  ["fit", uiText("Encuadrar todo"), uiText("Cámara"), "0"],
  ["zoomIn", uiText("Acercar"), uiText("Cámara"), "+"],
  ["zoomOut", uiText("Alejar"), uiText("Cámara"), "-"],
  ["top", uiText("Planta"), uiText("Cámara"), "7"],
  ["front", uiText("Vista frontal"), uiText("Cámara"), "1"],
  ["perspective", uiText("Perspectiva"), uiText("Cámara"), "3"],
  ["walk", uiText("Entrar / salir de Recorrer"), uiText("Cámara"), "V"],
  ["library", uiText("Mostrar biblioteca"), uiText("Interfaz"), "B"],
  ["focus", uiText("Concentración"), uiText("Interfaz"), "Shift+F"],
  ["help", uiText("Ayuda y atajos"), uiText("Interfaz"), "F1"],
  ["palette", uiText("Buscar acciones"), uiText("Interfaz"), "Ctrl+K"],
  [
    "hierarchy",
    uiText("Mostrar u ocultar el árbol"),
    uiText("Interfaz"),
    "Ctrl+B",
  ],
] as const;
export type CommandId = (typeof commands)[number][0];
export type Bindings = Record<CommandId, string>;
export const defaultBindings = Object.fromEntries(
  commands.map(([id, , , chord]) => [id, chord]),
) as Bindings;
type KeyEvent = Pick<
  KeyboardEvent,
  "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
>;
export function keyChord(e: KeyEvent) {
  if (["Control", "Meta", "Alt", "Shift", "AltGraph"].includes(e.key))
    return "";
  let key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (e.code === "NumpadAdd" || key === "=") key = "+";
  if (e.code === "NumpadSubtract" || key === "_") key = "-";
  return [
    e.ctrlKey || e.metaKey ? "Ctrl" : "",
    e.altKey ? "Alt" : "",
    e.shiftKey && !["+", "-", "?"].includes(key) ? "Shift" : "",
    key,
  ]
    .filter(Boolean)
    .join("+");
}
export function matches(e: KeyEvent, id: CommandId, bindings: Bindings) {
  const chord = keyChord(e);
  if (chord === bindings[id]) return true;
  if (bindings[id] !== defaultBindings[id]) return false;
  return (
    (id === "redo" && chord === "Ctrl+Shift+Z") ||
    (id === "delete" && chord === "Backspace") ||
    (id === "fit" && chord === "Home") ||
    (id === "help" && chord === "?")
  );
}
export function bindingError(
  id: CommandId,
  chord: string,
  bindings: Bindings,
): string | null {
  if (!chord) return "Pulsa una tecla con sus modificadores.";
  if (
    [
      "Escape",
      " ",
      "Space",
      "W",
      "A",
      "S",
      "D",
      "[",
      "]",
      "{",
      "}",
      "Home",
      "Backspace",
      "?",
      "Ctrl+Shift+Z",
    ].includes(chord) ||
    /Arrow|PageUp|PageDown|Tab/.test(chord)
  )
    return "Combinación reservada para navegación, texto o cancelación.";
  if (
    [
      "Alt+F4",
      "Ctrl+W",
      "Ctrl+R",
      "Ctrl+L",
      "Ctrl+T",
      "Ctrl+N",
      "Ctrl+Shift+W",
      "Ctrl+Shift+R",
      "F5",
      "F11",
      "F12",
    ].includes(chord)
  )
    return "Esta combinación pertenece al sistema o al navegador.";
  const conflict = commands.find(
    ([other]) => other !== id && bindings[other] === chord,
  );
  return conflict ? `Ya se usa para «${conflict[1]}».` : null;
}
const storageKey = "atelier-shortcuts-v1";
let cachedRaw: string | null | undefined,
  cached: Bindings = defaultBindings;
function snapshot() {
  const raw = localStorage.getItem(storageKey);
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = { ...defaultBindings };
  try {
    const input = JSON.parse(raw ?? "{}");
    // Apply the complete map so legitimate swaps survive a restart.
    const candidate = {
      ...defaultBindings,
      ...Object.fromEntries(
        commands.map(([id]) => [
          id,
          typeof input[id] === "string" ? input[id] : defaultBindings[id],
        ]),
      ),
    };
    for (const [id] of commands)
      if (!bindingError(id, candidate[id], candidate))
        cached[id] = candidate[id];
    if (new Set(Object.values(cached)).size !== commands.length)
      cached = { ...defaultBindings };
  } catch {
    /* Invalid preferences fall back to the default map. */
  }
  return cached;
}
export function saveBindings(bindings: Bindings) {
  localStorage.setItem(storageKey, JSON.stringify(bindings));
  window.dispatchEvent(new Event("atelier-shortcuts"));
}
function subscribe(fn: () => void) {
  window.addEventListener("atelier-shortcuts", fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener("atelier-shortcuts", fn);
    window.removeEventListener("storage", fn);
  };
}
export function useShortcuts() {
  return useSyncExternalStore(subscribe, snapshot);
}
export function shortcutLabel(chord: string) {
  return chord
    .replaceAll("Shift", "Mayús")
    .replace("Delete", "Supr")
    .replaceAll("+", " + ")
    .trim();
}
