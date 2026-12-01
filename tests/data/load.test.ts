// Loading site.json never throws and never leaves a promise rejected with nobody listening:
// a server that sends the headers and then stalls on the body gets the "connection dropped"
// answer when the time limit is reached, and data the normaliser cannot read is "broken".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSite } from '../../src/data/load';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { baseURI: 'http://127.0.0.1:8000/' });
  vi.stubGlobal('window', {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A response whose body never arrives. */
const stalled = () => ({ ok: true, text: () => new Promise<string>(() => {}) }) as unknown as Response;

describe('loadSite', () => {
  it('gives up on a body that never arrives, without an unhandled rejection', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(stalled()));
    const result = loadSite();
    let settled: unknown = 'still waiting';
    void result.then((value) => (settled = value));
    // A rejection nobody handles fails this test on its own (vitest reports it as an error).
    await vi.advanceTimersByTimeAsync(16_000);
    expect(settled).toEqual({ ok: false, error: 'network' });
  });

  it('gives up on a server that answers nothing', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
    const result = loadSite();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await result).toEqual({ ok: false, error: 'network' });
  });

  it('answers "broken" for data that is not an object and "missing" for a 404', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, text: () => Promise.resolve('[1, 2]') }));
    expect(await loadSite()).toEqual({ ok: false, error: 'broken' });
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, text: () => Promise.resolve('{"company": {"name": "Cut') }));
    expect(await loadSite()).toEqual({ ok: false, error: 'broken' });
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, text: () => Promise.resolve('') }));
    expect(await loadSite()).toEqual({ ok: false, error: 'missing' });
  });
});
