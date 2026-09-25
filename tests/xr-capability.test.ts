import { describe, it, expect } from "vitest";
import { diagnoseXR } from "../packages/viewer-runtime/xr-capability";
describe("diagnóstico XR", () => {
  it("no confunde un contexto seguro sin sesión con un fallo HTTPS", async () => {
    const result = await diagnoseXR(true, {
      isSessionSupported: async () => false,
    });
    expect(result.state).toBe("unavailable");
    expect(result.message).toContain("El contexto es seguro");
  });
  it("distingue origen inseguro, API ausente y permiso de iframe", async () => {
    expect((await diagnoseXR(false)).state).toBe("insecure");
    expect((await diagnoseXR(true)).state).toBe("api-missing");
    expect((await diagnoseXR(true, undefined, false)).state).toBe("blocked");
  });
  it("refleja conexión y desconexión sin cachear un falso negativo", async () => {
    let connected = false;
    const xr = { isSessionSupported: async () => connected };
    expect((await diagnoseXR(true, xr)).state).toBe("unavailable");
    connected = true;
    expect((await diagnoseXR(true, xr)).state).toBe("ready");
    connected = false;
    expect((await diagnoseXR(true, xr)).state).toBe("unavailable");
  });
  it("explica bloqueo de permiso y captura fallos del navegador", async () => {
    expect(
      (
        await diagnoseXR(true, {
          isSessionSupported: async () => {
            throw new DOMException("denied", "SecurityError");
          },
        })
      ).state,
    ).toBe("blocked");
    expect(
      (
        await diagnoseXR(true, {
          isSessionSupported: async () => {
            throw Error("driver");
          },
        })
      ).state,
    ).toBe("unavailable");
  });
});
