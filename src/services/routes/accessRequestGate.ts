export function createAccessRequestGate() {
  let generation = 0;
  let controller: AbortController | null = null;

  function invalidate(): void {
    generation += 1;
    controller?.abort();
    controller = null;
  }

  function begin(): { id: number; signal: AbortSignal } {
    invalidate();
    controller = new AbortController();
    return { id: generation, signal: controller.signal };
  }

  function isCurrent(id: number): boolean {
    return id === generation;
  }

  function complete(id: number): void {
    if (isCurrent(id)) controller = null;
  }

  return { invalidate, begin, isCurrent, complete };
}
