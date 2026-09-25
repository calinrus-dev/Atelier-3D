/** Serializes writes, including thumbnails, so an older save cannot finish last. */
export class SaveQueue {
  private tail: Promise<unknown> = Promise.resolve();
  enqueue<T>(save: () => Promise<T>): Promise<T> {
    const task = this.tail.then(save);
    // Keep the queue usable after a failed save; the returned task still rejects.
    this.tail = task.catch(() => undefined);
    return task;
  }
}
