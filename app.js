// app.js — Boot + wiring (thin entry point)
// Composes store, engine, and UI components into #app.

import { INIT_STATE } from "./lib/types.js";
import { createStore } from "./lib/store.js";
import { checkGPU, loadModel, chat, stop, resetChat } from "./lib/engine.js";
import {
  Header, Progress, TabBar, Toolbar,
  ChatPanel, InputBar, CmdPanel, NotesPanel, SysPanel,
} from "./lib/ui.js";

const store = createStore(INIT_STATE);

// ── Actions (bridge UI events → engine) ──
const actions = {
  onSend:        (text) => chat(store, text),
  onStop:        ()     => stop(),
  onClear:       ()     => { resetChat(store); chatPanel._reset(); },
  onModelChange: (id)   => loadModel(store, id),
};

// ── Mount components ──
const app = document.getElementById("app");
const chatPanel = ChatPanel(store);

[
  Header(store),
  Progress(store),
  Toolbar(store, actions),
  TabBar(store),
  chatPanel,
  CmdPanel(store, actions),
  NotesPanel(store),
  SysPanel(store),
  InputBar(store, actions),
].forEach(c => app.appendChild(c));

// ── Boot ──
(async () => {
  const ok = await checkGPU(store);
  if (ok) await loadModel(store, store.get("modelId"));
})();
