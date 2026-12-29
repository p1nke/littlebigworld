// Everything that can go wrong while getting data, as codes the app has words for:
// offline | busy | timeout | too-big | empty | blocked, plus `bad-file` for uploads. The message is for developers.
export class DataError extends Error {
  constructor(code, message, more = {}) { super(message); this.name = 'DataError'; this.code = code; Object.assign(this, more); }
}
// Cancelled by the visitor: not something to show, so it looks like every other cancelled request.
export const cancelled = () => Object.assign(new Error('cancelled'), { name: 'AbortError', code: 'cancelled' });
export const stopIfCancelled = (signal) => { if (signal?.aborted) throw cancelled(); };
export const isOffline = () => globalThis.navigator?.onLine === false;
