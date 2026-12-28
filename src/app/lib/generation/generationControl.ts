/**
 * Owns the currently active metadata-generation run.
 *
 * Every generation path (batch Generate, per-file Regenerate, single-file
 * Generate) acquires a run here so only one can be active at a time, and all
 * of them pass its AbortSignal into the AI request so Cancel can abort
 * in-flight HTTP requests immediately.
 */

export type GenerationRun = {
  id: number;
  signal: AbortSignal;
};

let nextRunId = 0;
let activeRun: { id: number; controller: AbortController } | null = null;

/** Starts a new run, or returns null while another run is still active. */
export function beginGeneration(): GenerationRun | null {
  if (activeRun) return null;
  const controller = new AbortController();
  activeRun = { id: ++nextRunId, controller };
  return { id: activeRun.id, signal: controller.signal };
}

/** Ends `run`; stale runs cannot clear a newer run's lock. */
export function endGeneration(run: GenerationRun): void {
  if (activeRun?.id === run.id) activeRun = null;
}

/** Aborts the active run. The lock stays held until that run's finally block ends it. */
export function cancelGeneration(): boolean {
  if (!activeRun || activeRun.controller.signal.aborted) return false;
  activeRun.controller.abort();
  return true;
}

/** True while any generation path is running, including while it unwinds after cancel. */
export function isGenerationActive(): boolean {
  return activeRun !== null;
}
