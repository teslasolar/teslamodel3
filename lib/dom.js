// lib/dom.js — Micro DOM utilities
// Tagged-template helpers + element factory for concise component authoring.

export const $ = (sel, ctx = document) => ctx.querySelector(sel);
export const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// Create element: el("div", { cls: "foo", onclick: fn }, child1, child2)
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k[0] === "o" && k[1] === "n") e.addEventListener(k.slice(2), v);
    else if (k === "cls") e.className = v;
    else if (k === "txt") e.textContent = v;
    else if (v === false || v == null) { /* skip falsy boolean */ }
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c != null) e.append(typeof c === "string" ? c : c);
  }
  return e;
}

// Parse HTML string → first element
export function html(str) {
  const t = document.createElement("template");
  t.innerHTML = str.trim();
  return t.content.firstChild;
}

// Escape for safe innerHTML insertion
const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s).replace(/[&<>"']/g, c => ESC_MAP[c]);
