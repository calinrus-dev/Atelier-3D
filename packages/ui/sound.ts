let audio: AudioContext | undefined;
export function playSound(kind: "complete" | "place" | "error" | "step") {
  if (localStorage.getItem("atelier-sounds") !== "true") return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const notes =
      kind === "complete"
        ? [523.25, 659.25, 783.99]
        : kind === "place"
          ? [440]
          : kind === "step"
            ? [82]
            : [220, 196];
    notes.forEach((frequency, i) => {
      const o = audio!.createOscillator(),
        gain = audio!.createGain(),
        t = audio!.currentTime + i * 0.065;
      o.type = "sine";
      o.frequency.value = frequency;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(
        kind === "step" ? 0.014 : 0.035,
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
