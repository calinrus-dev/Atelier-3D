import en from "./en.json";
import fr from "./fr.json";
import de from "./de.json";
import it from "./it.json";
import pt from "./pt.json";
import zh from "./zh.json";
import hi from "./hi.json";
export const locales = {
  es: "Español",
  en: "English",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
  pt: "Português",
  zh: "中文",
  hi: "हिन्दी",
} as const;
export type Locale = keyof typeof locales;
const dictionaries: Record<string, Record<string, string>> = {
  en,
  fr,
  de,
  it,
  pt,
  zh,
  hi,
};
function readLocale(): Locale {
  try {
    const value =
      typeof localStorage === "undefined"
        ? "es"
        : localStorage.getItem("atelier-language");
    return value && value in locales ? (value as Locale) : "es";
  } catch {
    return "es";
  }
}
let active = readLocale();
export const currentLocale = () => active;
export function setLocale(locale: Locale) {
  active = locale;
  if (typeof localStorage !== "undefined")
    localStorage.setItem("atelier-language", locale);
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}
export function applyLanguageFont() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = active;
  if (!["zh", "hi"].includes(active) || typeof FontFace === "undefined") return;
  const font = new FontFace(
    "AtelierLanguage",
    `url("${new URL(documentFont(), document.baseURI).href}")`,
  );
  void font
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
      document.documentElement.style.setProperty(
        "--language-font",
        "AtelierLanguage",
      );
    })
    .catch(() => {});
}
applyLanguageFont();
export function t(message: string, values: readonly unknown[] = []): string {
  const translated = dictionaries[active]?.[message] ?? message;
  return translated.replace(/\{(\d+)\}/g, (whole, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : whole,
  );
}
export function nativeMessage(message: string): string {
  if (active === "es") return message;
  const dictionary = dictionaries[active];
  if (dictionary[message]) return dictionary[message];
  const prefix = message.startsWith("Error: ") ? "Error: " : "",
    body = message.slice(prefix.length);
  if (dictionary[body]) return prefix + dictionary[body];
  return message;
}
export function documentFont() {
  return `fonts/${active === "zh" ? "NotoSansSC.ttf" : active === "hi" ? "NotoSansDevanagari.ttf" : "NotoSans.ttf"}`;
}
