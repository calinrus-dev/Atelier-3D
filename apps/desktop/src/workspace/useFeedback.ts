import { useState, useCallback } from "react";
import { playSound } from "../../../../packages/ui/sound";

export function useFeedback() {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const run = useCallback(async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      playSound("error");
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }, []);
  return { busy, setBusy, notice, setNotice, error, setError, run };
}
export type Feedback = ReturnType<typeof useFeedback>;
