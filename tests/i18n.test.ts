import { it, expect, afterEach } from "vitest";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import {
  locales,
  setLocale,
  t,
  documentFont,
  type Locale,
} from "../packages/i18n";
import { wavBytes } from "../packages/viewer-runtime/audio";
import { newProject, defaultRoom, identity } from "../packages/document";
import { technicalPDF } from "../packages/export-core/technical-pdf";
import english from "../packages/i18n/en.json";
afterEach(() => setLocale("es"));
for (const language of Object.keys(locales) as Locale[]) {
  it(`idioma ${language}: marcadores, formatos binarios y PDF con fuente incluida`, async () => {
    setLocale(language);
    if (language !== "es") {
      const dict = JSON.parse(
        await readFile(`packages/i18n/${language}.json`, "utf8"),
      );
      expect(Object.keys(dict).sort()).toEqual(Object.keys(english).sort());
      for (const [key, value] of Object.entries(dict)) {
        const tokens = (s: string) =>
          [...new Set(s.match(/\{\d+\}/g) ?? [])].sort();
        expect(tokens(String(value)), key).toEqual(tokens(key));
      }
      expect(t("Guardar")).toBe(dict["Guardar"]);
    }
    expect(t("ATELIER")).toBe("ATELIER");
    const wav = new Uint8Array(
      wavBytes(new Float32Array(480), new Float32Array(480)),
    );
    expect(new TextDecoder().decode(wav.slice(8, 16))).toBe("WAVEfmt ");
    const doc = newProject(
      language === "hi"
        ? "Atelier · कमरा"
        : language === "zh"
          ? "Atelier · 房间"
          : "Atelier · Étage",
    );
    doc.nodes = [
      {
        id: "room",
        parentId: null,
        name: t("Estancia"),
        asset: "a".repeat(64),
        path: "",
        matrix: identity(),
        visible: true,
        published: true,
        locked: false,
        materials: {},
        roomConfig: { ...defaultRoom },
      },
    ];
    const font = await readFile(`public/${documentFont()}`);
    const pdf = await technicalPDF(
      doc,
      { scale: 50, paper: "A4" },
      font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength),
    );
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    await mkdir("test-results", { recursive: true });
    await writeFile(`test-results/plan-${language}.pdf`, pdf);
  });
}
