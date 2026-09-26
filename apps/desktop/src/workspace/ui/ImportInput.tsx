import { t as uiText } from "../../../../../packages/i18n";
import type { ModelImport } from "../useModelImport";
import type { Feedback } from "../useFeedback";

type Input = Pick<ModelImport, "fileRef" | "stage"> & Pick<Feedback, "run">;

export function ImportInput(props: Input) {
  const { fileRef, stage, run } = props;
  return (
    <input
      ref={fileRef}
      hidden
      type="file"
      accept=".glb,.ifc"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f)
          void run(uiText("Analizando modelo…"), async () =>
            stage(f.name, await f.arrayBuffer()),
          );
        e.currentTarget.value = "";
      }}
    />
  );
}
