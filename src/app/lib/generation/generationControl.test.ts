import { describe, expect, it } from 'vitest';
import {
  beginGeneration,
  cancelGeneration,
  endGeneration,
  isGenerationActive,
} from './generationControl';

describe('generationControl', () => {
  it('allows only one active run at a time', () => {
    const run = beginGeneration()!;
    expect(run).not.toBeNull();
    expect(isGenerationActive()).toBe(true);
    expect(beginGeneration()).toBeNull();

    endGeneration(run);
    expect(isGenerationActive()).toBe(false);
    const next = beginGeneration();
    expect(next).not.toBeNull();
    endGeneration(next!);
    expect(isGenerationActive()).toBe(false);
  });

  it('keeps the lock held after cancel until the run ends', () => {
    const run = beginGeneration()!;
    expect(cancelGeneration()).toBe(true);
    expect(run.signal.aborted).toBe(true);
    expect(cancelGeneration()).toBe(false);
    expect(isGenerationActive()).toBe(true);
    expect(beginGeneration()).toBeNull();

    endGeneration(run);
    expect(isGenerationActive()).toBe(false);
  });

  it('ignores endGeneration from a stale run', () => {
    const first = beginGeneration()!;
    endGeneration(first);
    const second = beginGeneration()!;

    endGeneration(first);
    expect(isGenerationActive()).toBe(true);
    expect(second.signal.aborted).toBe(false);

    endGeneration(second);
    expect(isGenerationActive()).toBe(false);
  });
});
