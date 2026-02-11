// lib/store.js — Reactive pub/sub state store
// Single source of truth; components subscribe to slices.
// Uses structuredClone for deep init copy (Chrome 98+).

export function createStore(init) {
  let s = structuredClone(init);
  const subs = new Set();
  let emitting = false;
  const emit = () => {
    if (emitting) return; // re-entrancy guard
    emitting = true;
    subs.forEach(fn => fn(s));
    emitting = false;
  };
  return {
    get: (k) => s[k],
    set(p) { Object.assign(s, typeof p === "function" ? p(s) : p); emit(); },
    sub(fn) { subs.add(fn); fn(s); return () => subs.delete(fn); },
    snap: () => structuredClone(s),
  };
}
