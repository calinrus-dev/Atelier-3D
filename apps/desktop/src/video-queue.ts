/** Stop on interruption or failure. Unstarted native jobs remain on disk. */
export async function runQueuedExports(
  ids: string[],
  perform: (id: string) => Promise<boolean>,
  stopped: () => boolean,
  progress: (completed: number) => void,
) {
  let completed = 0;
  for (const id of ids) {
    if (stopped() || !(await perform(id))) break;
    progress(++completed);
  }
  return completed;
}
