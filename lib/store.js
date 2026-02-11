// lib/store.js — Reactive pub/sub state store
// Single source of truth; components subscribe to slices.

export function createStore(init) {
  let s = { ...init };
  const subs = new Set();
  const emit = () => subs.forEach(fn => fn(s));
  return {
    get: (k) => s[k],
    set(p) { Object.assign(s, typeof p === "function" ? p(s) : p); emit(); },
    sub(fn) { subs.add(fn); fn(s); return () => subs.delete(fn); },
    snap: () => ({ ...s }),
  };
}
