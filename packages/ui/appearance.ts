import { t as uiText } from "../i18n";
export type ThemeMode = "light" | "dark" | "system";
export const accents = [
  { name: uiText("Bosque"), color: "#466b54" },
  { name: uiText("Azul"), color: "#3265a0" },
  { name: uiText("Terracota"), color: "#a55339" },
  { name: uiText("Ciruela"), color: "#805276" },
  { name: uiText("Ocre"), color: "#987016" },
  { name: uiText("Grafito"), color: "#555d64" },
];
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const l1 = luminance(a),
    l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export function accessibleAccent(raw: string, dark: boolean) {
  if (!/^#[a-fA-F0-9]{6}$/.test(raw)) raw = "#466b54";
  const surface = dark ? "#1d2320" : "#efeee7";
  const original = rgb(raw);
  let color = raw;
  for (let i = 0; i <= 100 && contrast(color, surface) < 4.5; i++) {
    const t = i / 100;
    color =
      "#" +
      original
        .map((v) =>
          Math.round((v + (dark ? 1 - v : -v) * t) * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
  }
  const on =
    contrast(color, "#ffffff") >= contrast(color, "#15231a")
      ? "#ffffff"
      : "#15231a";
  return { color, on };
}
