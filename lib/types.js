// lib/types.js — ISA-level User Defined Types
// Atomic data shapes: every instance in the app is built from these.

// ── Status flags (CPU-flag style enum) ──
export const S = Object.freeze({
  IDLE: 0, LOAD: 1, READY: 2, GEN: 3, ERR: 4,
});

// ── UDT constructors (register-width factories) ──
export const Msg  = (role, text)           => ({ role, text, ts: Date.now() });
export const Mdl  = (id, label, vram)      => ({ id, label, vram });
export const Prog = (pct = 0, text = "")   => ({ pct, text });
export const Cmd  = (label, prompt, icon)  => ({ label, prompt, icon });
export const Note = (text)                 => ({ text, ts: Date.now() });

// ── Model catalog ──
// Model 3/Y: AMD Vega iGPU, shared 8GB RAM (needs WebGPU — Chrome 113+)
// Model S/X: AMD Navi 23 discrete, 8GB GDDR6
export const MODELS = [
  Mdl("SmolLM2-360M-Instruct-q4f32_1-MLC",   "SmolLM2 360M",  580),
  Mdl("SmolLM2-1.7B-Instruct-q4f32_1-MLC",   "SmolLM2 1.7B",  1400),
  Mdl("Phi-3.5-mini-instruct-q4f32_1-MLC",    "Phi-3.5 Mini",  2800),
];

// ── Quick-command catalog (car-context prompts) ──
export const CMDS = [
  Cmd("Road Trip Game",   "Suggest a fun word game to play on a road trip with passengers.", "\u{1F3B2}"),
  Cmd("Warning Light",    "Explain common Tesla dashboard warning lights and what each means.", "\u{26A0}"),
  Cmd("Charging Tips",    "Give me 5 quick tips for optimal Tesla battery charging.", "\u{1F50B}"),
  Cmd("Nearby Stops",     "What kinds of attractions should I look for during a charging stop?", "\u{1F4CD}"),
  Cmd("Tell a Joke",      "Tell me a short, clean joke for the road.", "\u{1F604}"),
  Cmd("Quick Quiz",       "Give me one fun trivia question and wait for my answer.", "\u{1F9E0}"),
  Cmd("Drive Playlist",   "Suggest 5 upbeat songs for a long highway drive.", "\u{1F3B5}"),
  Cmd("EV Fun Fact",      "Tell me one interesting fact about electric vehicles.", "\u{26A1}"),
];

// ── Tab enum ──
export const TAB = Object.freeze({
  CHAT: "chat", CMD: "cmd", NOTES: "notes", SYS: "sys",
});

// ── Default state shape ──
export const INIT_STATE = {
  status:   S.IDLE,
  stText:   "Initializing\u2026",
  stCls:    "",
  progress: Prog(),
  modelId:  MODELS[0].id,
  messages: [Msg("system", "You are a helpful, concise AI assistant running locally on a Tesla Model 3. Keep answers short and clear.")],
  tab:      TAB.CHAT,
  notes:    [],
  gpuInfo:  null,
  _partial: null,
};
