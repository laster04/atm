const running = new Set<Promise<void>>();

/**
 * Work that goes on after the request is answered, such as e-mails. It never
 * fails the request; an error is only logged, under `label`.
 */
export function inBackground(work: Promise<unknown>, label: string): void {
  const task: Promise<void> = work
    .then(() => undefined, (error) => console.error(`${label}:`, error))
    .finally(() => running.delete(task));
  running.add(task);
}

/** Resolves once nothing started above is still running. */
export async function backgroundDone(): Promise<void> {
  while (running.size > 0) await Promise.all(running);
}
