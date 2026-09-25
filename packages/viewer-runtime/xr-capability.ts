export type XRDiagnosis = {
  state: "ready" | "insecure" | "api-missing" | "blocked" | "unavailable";
  message: string;
};
export async function diagnoseXR(
  secure: boolean,
  xr?: Pick<XRSystem, "isSessionSupported">,
  allowed = true,
): Promise<XRDiagnosis> {
  if (!secure)
    return {
      state: "insecure",
      message:
        "Esta dirección no es un contexto seguro. Abre la publicación con HTTPS o en localhost en este mismo equipo.",
    };
  if (!allowed)
    return {
      state: "blocked",
      message:
        "Esta vista integrada no tiene permiso para iniciar VR. Abre la publicación en una pestaña independiente.",
    };
  if (!xr)
    return {
      state: "api-missing",
      message:
        "El contexto es seguro, pero este navegador no expone WebXR. Abre la escena en un navegador con soporte WebXR.",
    };
  try {
    return (await xr.isSessionSupported("immersive-vr"))
      ? { state: "ready", message: "Sesión VR disponible." }
      : {
          state: "unavailable",
          message:
            "El contexto es seguro y WebXR está disponible, pero el navegador no detecta una sesión VR. Comprueba la conexión del dispositivo o prueba el navegador externo.",
        };
  } catch (error) {
    return error instanceof Error && error.name === "SecurityError"
      ? {
          state: "blocked",
          message:
            "El navegador ha bloqueado el permiso de VR. Revisa los permisos del sitio o abre la escena en una pestaña independiente.",
        }
      : {
          state: "unavailable",
          message:
            "No se ha podido consultar la sesión VR. Vuelve a comprobar después de conectar el dispositivo.",
        };
  }
}
