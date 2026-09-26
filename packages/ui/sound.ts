let audio: AudioContext | undefined;
export function playSound(
  kind: "complete" | "place" | "error" | "step",
  surface?: string,
) {
  if (localStorage.getItem("atelier-sounds") !== "true") return;
  try {
    audio ??= new AudioContext();
    const stored = Number(localStorage.getItem("atelier-volume") ?? "0.7"),
      volume = Number.isFinite(stored) ? Math.max(0, Math.min(1, stored)) : 0.7;
    if (volume === 0) return;
    void audio.resume();
    const notes =
      kind === "complete"
        ? [523.25, 659.25, 783.99]
        : kind === "place"
          ? [440]
          : kind === "step"
            ? [
                surface === "carpet"
                  ? 55
                  : ["oak", "parquet"].includes(surface ?? "")
                    ? 125
                    : surface === "tiles" || surface === "marble"
                      ? 200
                      : 82,
              ]
            : [220, 196];
    notes.forEach((frequency, i) => {
      const o = audio!.createOscillator(),
        gain = audio!.createGain(),
        t = audio!.currentTime + i * 0.065;
      o.type = kind === "step" && surface !== "carpet" ? "triangle" : "sine";
      o.frequency.value = frequency;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(
        (kind === "step" ? 0.014 : 0.035) * volume,
        t + 0.01,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      o.connect(gain);
      gain.connect(audio!.destination);
      o.start(t);
      o.stop(t + 0.19);
      o.onended = () => {
        o.disconnect();
        gain.disconnect();
      };
    });
  } catch {
    /* Audio is optional and must never interrupt a completed operation. */
  }
}
