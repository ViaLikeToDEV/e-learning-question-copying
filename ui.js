// === Design system: tokens, components, motion, drag, toasts ===
// Loaded between shared.js and the per-site script in both manifest entries.
// Content scripts in one entry share an isolated-world scope, so these
// top-level bindings are visible to content.js and ai-inject.js.
//
// Everything is namespaced .qr-* and carries an explicit reset, because the
// host pages (Open edX + Bootstrap, and three AI chat apps) style bare tags.

const QR_CSS = `
.qr-root {
  --qr-void: #0B0E11;
  --qr-panel: #12171C;
  --qr-line: #1E262E;
  --qr-edge: #2C3843;
  --qr-dim: #6B7A87;
  --qr-text: #C6D0D9;
  --qr-signal: #4DE1C1;
  --qr-standby: #FFB347;
  --qr-alert: #FF6B6B;

  --qr-mono: ui-monospace, "SF Mono", "JetBrains Mono", Consolas, monospace;
  --qr-sans: "IBM Plex Sans Thai", "Noto Sans Thai", "Leelawadee UI", system-ui, sans-serif;

  --qr-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --qr-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --qr-ease-in: cubic-bezier(0.7, 0, 0.84, 0);
  --qr-fast: 120ms;
  --qr-base: 220ms;
  --qr-slow: 380ms;
}

.qr-root, .qr-root * {
  box-sizing: border-box;
}

/* ---- panel shell ---- */

.qr-panel.qr-panel {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 2147483000;
  width: 300px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--qr-line);
  border-radius: 2px;
  background: rgba(11, 14, 17, 0.92);
  backdrop-filter: blur(10px);
  color: var(--qr-text);
  font-family: var(--qr-sans);
  font-size: 12px;
  line-height: 1.45;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  user-select: none;
}

.qr-panel[data-animating="1"] {
  transition: transform var(--qr-slow) var(--qr-ease-spring);
}

/* mount animation lives on the inner shell so it never fights the
   transform the drag controller owns on .qr-panel */
.qr-shell {
  opacity: 0;
  transform: translateY(-8px);
  transition: opacity var(--qr-slow) var(--qr-ease-out),
              transform var(--qr-slow) var(--qr-ease-out);
}

.qr-panel[data-ready="1"] .qr-shell {
  opacity: 1;
  transform: none;
}

/* ---- header / drag handle ---- */

.qr-head.qr-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 10px;
  border-bottom: 1px solid var(--qr-line);
  cursor: grab;
  touch-action: none;
}

.qr-head:focus-visible {
  outline: 2px solid var(--qr-signal);
  outline-offset: -2px;
}

.qr-panel[data-dragging="1"] .qr-head {
  cursor: grabbing;
}

.qr-grip {
  flex: none;
  width: 10px;
  height: 12px;
  background-image: radial-gradient(var(--qr-dim) 1px, transparent 1px);
  background-size: 4px 4px;
  opacity: 0.7;
  transition: opacity var(--qr-fast) var(--qr-ease-out);
}

.qr-head:hover .qr-grip { opacity: 1; }

.qr-title {
  flex: 1;
  font-family: var(--qr-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--qr-text);
}

.qr-head-count {
  font-family: var(--qr-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--qr-dim);
  opacity: 0;
  transition: opacity var(--qr-base) var(--qr-ease-out);
}

.qr-panel[data-collapsed="1"] .qr-head-count { opacity: 1; }
.qr-panel[data-collapsed="1"] .qr-head { border-bottom-color: transparent; }

.qr-icon-btn.qr-icon-btn {
  flex: none;
  margin: 0;
  padding: 2px 6px;
  border: 1px solid transparent;
  border-radius: 2px;
  background: transparent;
  color: var(--qr-dim);
  font-family: var(--qr-mono);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  appearance: none;
  transition: color var(--qr-fast) var(--qr-ease-out),
              border-color var(--qr-fast) var(--qr-ease-out),
              transform var(--qr-base) var(--qr-ease-spring);
}

.qr-icon-btn:hover { color: var(--qr-text); border-color: var(--qr-line); }
.qr-icon-btn:focus-visible { outline: 2px solid var(--qr-signal); outline-offset: 1px; }
.qr-panel[data-collapsed="1"] .qr-collapse { transform: rotate(180deg); }

/* ---- collapse + disclosure folds (animatable height, no JS measuring) ---- */

.qr-fold {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows var(--qr-base) var(--qr-ease-out),
              opacity var(--qr-fast) var(--qr-ease-out);
}

.qr-fold[data-open="1"] {
  grid-template-rows: 1fr;
  opacity: 1;
}

.qr-fold-inner {
  overflow: hidden;
  min-height: 0;
}

/* ---- signal strip (the one animated surface in the panel) ---- */

.qr-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-bottom: 1px solid var(--qr-line);
}

.qr-strip-count {
  flex: none;
  font-family: var(--qr-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--qr-dim);
  white-space: nowrap;
  transition: color var(--qr-base) var(--qr-ease-out);
}

.qr-strip[data-state="recv"] .qr-strip-count { color: var(--qr-signal); }
.qr-strip[data-state="wait"] .qr-strip-count { color: var(--qr-standby); }
.qr-strip[data-empty="1"] .qr-strip-count { color: var(--qr-standby); }

.qr-strip-line {
  position: relative;
  flex: 1;
  height: 1px;
  min-width: 24px;
  background: var(--qr-edge);
  overflow: hidden;
}

.qr-strip-line::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 40%;
  opacity: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, var(--qr-signal), transparent);
}

.qr-strip[data-state="send"] .qr-strip-line::after {
  opacity: 1;
  animation: qr-sweep 700ms var(--qr-ease-out) 1 both;
}

.qr-strip[data-state="wait"] .qr-strip-line::after {
  opacity: 1;
  background: linear-gradient(90deg, transparent, var(--qr-standby), transparent);
  animation: qr-sweep 2200ms linear infinite;
}

.qr-strip[data-state="recv"] .qr-strip-line {
  animation: qr-pulse 900ms var(--qr-ease-out) 2 both;
}

@keyframes qr-sweep {
  from { transform: translateX(-100%); }
  to   { transform: translateX(350%); }
}

@keyframes qr-pulse {
  0%   { background: var(--qr-signal); box-shadow: 0 0 8px 0 var(--qr-signal); }
  100% { background: var(--qr-edge); box-shadow: 0 0 0 0 transparent; }
}

.qr-channel.qr-channel {
  flex: none;
  margin: 0;
  padding: 3px 6px;
  border: 1px solid var(--qr-edge);
  border-radius: 2px;
  background: var(--qr-panel);
  color: var(--qr-text);
  font-family: var(--qr-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  appearance: none;
  transition: border-color var(--qr-fast) var(--qr-ease-out);
}

.qr-channel:hover { border-color: var(--qr-dim); }
.qr-channel:focus-visible { outline: 2px solid var(--qr-signal); outline-offset: 1px; }

/* ---- buttons ---- */

.qr-btn.qr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--qr-edge);
  border-radius: 2px;
  background: #161C22;
  color: var(--qr-text);
  font-family: var(--qr-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.09em;
  line-height: 1.2;
  text-transform: uppercase;
  text-shadow: none;
  white-space: nowrap;
  cursor: pointer;
  appearance: none;
  transition: background var(--qr-fast) var(--qr-ease-out),
              border-color var(--qr-fast) var(--qr-ease-out),
              color var(--qr-fast) var(--qr-ease-out),
              transform var(--qr-base) var(--qr-ease-spring);
}

.qr-btn:hover:not(:disabled) { border-color: var(--qr-dim); background: #1C242B; }
.qr-btn:active:not(:disabled) { transform: scale(0.97); transition-duration: var(--qr-fast); }
.qr-btn:focus-visible { outline: 2px solid var(--qr-signal); outline-offset: 2px; }
.qr-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.qr-btn-primary.qr-btn-primary {
  border-color: var(--qr-signal);
  background: rgba(77, 225, 193, 0.12);
  color: var(--qr-signal);
}

.qr-btn-primary:hover:not(:disabled) {
  background: rgba(77, 225, 193, 0.2);
  border-color: var(--qr-signal);
}

.qr-btn-mini.qr-btn-mini {
  padding: 4px 9px;
  font-size: 10px;
  letter-spacing: 0.08em;
}

.qr-label {
  transition: opacity var(--qr-fast) var(--qr-ease-out);
}

.qr-btn[data-flash="1"] .qr-label { opacity: 0; }

/* ---- panel rows ---- */

.qr-actions {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 8px;
  padding: 10px;
}

.qr-switches {
  padding: 4px 10px 8px;
  border-top: 1px solid var(--qr-line);
}

.qr-switch-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 7px 0;
  cursor: pointer;
}

.qr-switch-label {
  flex: 1;
  font-family: var(--qr-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--qr-dim);
  transition: color var(--qr-fast) var(--qr-ease-out);
}

.qr-switch-row:hover .qr-switch-label { color: var(--qr-text); }

.qr-switch {
  position: relative;
  flex: none;
  width: 34px;
  height: 18px;
}

.qr-switch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  opacity: 0;
  cursor: pointer;
  z-index: 2;
}

.qr-track {
  position: absolute;
  inset: 0;
  border: 1px solid var(--qr-edge);
  border-radius: 2px;
  background: var(--qr-panel);
  transition: border-color var(--qr-fast) var(--qr-ease-out),
              background var(--qr-fast) var(--qr-ease-out);
}

.qr-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  background: var(--qr-dim);
  transition: transform var(--qr-base) var(--qr-ease-spring),
              background var(--qr-fast) var(--qr-ease-out);
}

.qr-switch input:checked ~ .qr-track {
  border-color: var(--qr-signal);
  background: rgba(77, 225, 193, 0.12);
}

.qr-switch input:checked ~ .qr-thumb {
  transform: translateX(16px);
  background: var(--qr-signal);
}

.qr-switch input:focus-visible ~ .qr-track {
  outline: 2px solid var(--qr-signal);
  outline-offset: 2px;
}

/* ---- prompt template disclosure ---- */

.qr-disclosure { border-top: 1px solid var(--qr-line); }

.qr-disc-head.qr-disc-head {
  display: flex;
  align-items: center;
  width: 100%;
  margin: 0;
  padding: 9px 10px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--qr-dim);
  font-family: var(--qr-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-align: left;
  cursor: pointer;
  appearance: none;
  transition: color var(--qr-fast) var(--qr-ease-out);
}

.qr-disc-head:hover { color: var(--qr-text); }
.qr-disc-head:focus-visible { outline: 2px solid var(--qr-signal); outline-offset: -2px; }

.qr-chev {
  margin-left: auto;
  transition: transform var(--qr-base) var(--qr-ease-out);
}

.qr-disc-head[aria-expanded="true"] .qr-chev { transform: rotate(180deg); }

.qr-template-wrap { padding: 0 10px 10px; }

.qr-textarea.qr-textarea {
  display: block;
  width: 100%;
  height: 108px;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--qr-edge);
  border-radius: 2px;
  background: var(--qr-void);
  color: var(--qr-text);
  font-family: var(--qr-mono);
  font-size: 11px;
  line-height: 1.5;
  resize: vertical;
  user-select: text;
  appearance: none;
  transition: border-color var(--qr-fast) var(--qr-ease-out);
}

.qr-textarea:focus { outline: none; border-color: var(--qr-signal); }

/* ---- per-question button row (lives in host DOM, no .qr-root ancestor) ---- */

.qr-qrow.qr-qrow {
  display: inline-flex;
  gap: 6px;
  margin-top: 8px;
}

/* ---- answer fill highlight ---- */

.qr-hit.qr-hit {
  border-radius: 2px;
  animation: qr-hit 900ms var(--qr-ease-out) 3 both;
}

@keyframes qr-hit {
  0%   { box-shadow: 0 0 0 0 rgba(77, 225, 193, 0.5); background-color: rgba(77, 225, 193, 0.12); }
  70%  { box-shadow: 0 0 0 6px rgba(77, 225, 193, 0); background-color: rgba(77, 225, 193, 0.04); }
  100% { box-shadow: 0 0 0 0 rgba(77, 225, 193, 0); background-color: transparent; }
}

/* ---- toast stack ---- */

.qr-toasts.qr-toasts {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  max-width: min(440px, calc(100vw - 32px));
  pointer-events: none;
}

.qr-toast.qr-toast {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  overflow: hidden;
  padding: 9px 12px 9px 13px;
  border: 1px solid var(--qr-edge);
  border-left: 3px solid var(--qr-signal);
  border-radius: 2px;
  background: rgba(11, 14, 17, 0.95);
  backdrop-filter: blur(10px);
  color: var(--qr-text);
  font-family: var(--qr-sans);
  font-size: 12.5px;
  line-height: 1.45;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  opacity: 0;
  transform: translateX(24px);
  transition: opacity var(--qr-base) var(--qr-ease-out),
              transform var(--qr-base) var(--qr-ease-out);
  pointer-events: auto;
}

.qr-toast[data-in="1"] { opacity: 1; transform: none; }

.qr-toast[data-out="1"] {
  opacity: 0;
  transform: translateX(24px);
  transition-duration: var(--qr-fast);
  transition-timing-function: var(--qr-ease-in);
}

.qr-toast[data-type="standby"] { border-left-color: var(--qr-standby); }
.qr-toast[data-type="alert"] { border-left-color: var(--qr-alert); }

.qr-toast-tag {
  flex: none;
  font-family: var(--qr-mono);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--qr-signal);
}

.qr-toast[data-type="standby"] .qr-toast-tag { color: var(--qr-standby); }
.qr-toast[data-type="alert"] .qr-toast-tag { color: var(--qr-alert); }

.qr-toast-msg { flex: 1; }

.qr-toast-scan {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  overflow: hidden;
  background: var(--qr-line);
}

.qr-toast-scan::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 35%;
  background: linear-gradient(90deg, transparent, var(--qr-standby), transparent);
  animation: qr-sweep 2200ms linear infinite;
}

/* ---- reduced motion ---- */

@media (prefers-reduced-motion: reduce) {
  .qr-root, .qr-root *, .qr-btn, .qr-qrow, .qr-qrow *, .qr-hit {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

function injectStyles() {
  if (document.querySelector("style[data-qr-styles]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-qr-styles", "");
  style.textContent = QR_CSS;
  (document.head || document.documentElement).appendChild(style);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// el("button", "qr-btn qr-btn-primary", { type: "button" })
function el(tag, className, props) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (props) Object.assign(node, props);
  return node;
}

// variant: "ghost" (default) | "primary"
function createButton(label, variant, extraClass) {
  const classes = ["qr-btn"];
  if (variant === "primary") classes.push("qr-btn-primary");
  if (extraClass) classes.push(extraClass);

  const button = el("button", classes.join(" "), { type: "button" });
  button.appendChild(el("span", "qr-label", { textContent: label }));
  return button;
}

function setButtonLabel(button, label) {
  const span = button.querySelector(".qr-label");
  if (span) span.textContent = label;
  button._qrIdleLabel = label;
}

// Crossfades to a confirmation label and back — replaces the innerText swap
// plus setTimeout pattern that used to be duplicated at three call sites.
function flashButton(button, tempLabel, durationMs) {
  const span = button.querySelector(".qr-label");
  if (!span) return;

  if (button._qrFlash) {
    clearTimeout(button._qrFlash.swap);
    clearTimeout(button._qrFlash.back);
    clearTimeout(button._qrFlash.settle);
  } else {
    button._qrIdleLabel = span.textContent;
  }

  const idle = button._qrIdleLabel;
  const fade = prefersReducedMotion() ? 0 : 120;
  const hold = durationMs || 1500;

  button.dataset.flash = "1";

  const swap = setTimeout(() => {
    span.textContent = tempLabel;
    button.dataset.flash = "0";
  }, fade);

  const back = setTimeout(() => {
    button.dataset.flash = "1";
  }, hold + fade);

  const settle = setTimeout(() => {
    span.textContent = idle;
    button.dataset.flash = "0";
    button._qrFlash = null;
  }, hold + fade * 2);

  button._qrFlash = { swap: swap, back: back, settle: settle };
}

// Sliding switch: a hidden input keeps native semantics (label association,
// focus, change events) while track and thumb carry the visuals.
function createSwitch(labelText, checked, title) {
  const row = el("label", "qr-switch-row");
  if (title) row.title = title;

  const box = el("span", "qr-switch");
  const input = el("input", null, { type: "checkbox", checked: !!checked });

  box.appendChild(input);
  box.appendChild(el("span", "qr-track"));
  box.appendChild(el("span", "qr-thumb"));
  row.appendChild(el("span", "qr-switch-label", { textContent: labelText }));
  row.appendChild(box);

  return { root: row, input: input };
}

// .qr-fold animates grid-template-rows, so height transitions without
// measuring anything in JS.
function createFold(innerClass) {
  const fold = el("div", "qr-fold");
  fold.dataset.open = "0";
  const inner = el("div", "qr-fold-inner" + (innerClass ? " " + innerClass : ""));
  fold.appendChild(inner);

  return {
    root: fold,
    inner: inner,
    open: function (on) {
      fold.dataset.open = on ? "1" : "0";
    },
    isOpen: function () {
      return fold.dataset.open === "1";
    }
  };
}

// === Drag controller ===
// Pointer Events + pointer capture, transform-based positioning, one rAF
// write per frame, clamped to the viewport, snaps to the nearest side edge.
function makeDraggable(panel, handle, opts) {
  opts = opts || {};
  const margin = opts.margin || 12;
  const onCommit = opts.onCommit || function () {};

  let x = margin;
  let y = margin;
  let dragging = false;
  let activePointer = null;
  let grabX = 0;
  let grabY = 0;
  let frame = 0;
  let pendingX = 0;
  let pendingY = 0;

  function size() {
    const rect = panel.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  function clamp(px, py) {
    const s = size();
    const maxX = Math.max(margin, window.innerWidth - s.w - margin);
    const maxY = Math.max(margin, window.innerHeight - s.h - margin);
    return {
      x: Math.min(Math.max(px, margin), maxX),
      y: Math.min(Math.max(py, margin), maxY)
    };
  }

  function write() {
    panel.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  }

  function setPosition(px, py, animate) {
    const next = clamp(px, py);
    x = next.x;
    y = next.y;
    panel.dataset.animating = animate && !prefersReducedMotion() ? "1" : "0";
    write();
  }

  function snap(animate) {
    const s = size();
    const rightEdge = Math.max(margin, window.innerWidth - s.w - margin);
    const targetX = x + s.w / 2 < window.innerWidth / 2 ? margin : rightEdge;
    setPosition(targetX, y, animate);
  }

  panel.addEventListener("transitionend", event => {
    if (event.propertyName === "transform") panel.dataset.animating = "0";
  });

  handle.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest("button")) return;

    dragging = true;
    activePointer = event.pointerId;
    grabX = event.clientX - x;
    grabY = event.clientY - y;
    panel.dataset.dragging = "1";
    panel.dataset.animating = "0";
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  handle.addEventListener("pointermove", event => {
    if (!dragging || event.pointerId !== activePointer) return;

    pendingX = event.clientX - grabX;
    pendingY = event.clientY - grabY;
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;
      const next = clamp(pendingX, pendingY);
      x = next.x;
      y = next.y;
      write();
    });
  });

  function endDrag(event) {
    if (!dragging || event.pointerId !== activePointer) return;

    dragging = false;
    activePointer = null;
    panel.dataset.dragging = "0";
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    snap(true);
    onCommit({ x: x, y: y });
  }

  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);

  handle.addEventListener("keydown", event => {
    const step = event.shiftKey ? 24 : 16;
    let dx = 0;
    let dy = 0;

    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;

    event.preventDefault();
    setPosition(x + dx, y + dy, true);
    onCommit({ x: x, y: y });
  });

  window.addEventListener("resize", () => {
    setPosition(x, y, false);
    snap(false);
  });

  return {
    setPosition: setPosition,
    snap: snap,
    getPosition: function () {
      return { x: x, y: y };
    },
    // Default resting place: the top-right corner the panel has always used.
    resetToDefault: function () {
      const s = size();
      setPosition(Math.max(margin, window.innerWidth - s.w - margin), margin, false);
    },
    // Re-clamp after the panel changes its own height (collapse, disclosure).
    reflow: function () {
      setPosition(x, y, false);
    }
  };
}

// === Toast stack ===
// One fixed container; toasts append into it and the column reflows when one
// leaves, so simultaneous toasts never overlap.
const QR_TOAST_TAGS = {
  signal: "OK",
  standby: "WAIT",
  alert: "ERROR",
  info: "INFO"
};

const Toasts = (function () {
  let stack = null;

  function container() {
    if (stack && stack.isConnected) return stack;
    injectStyles();
    stack = el("div", "qr-root qr-toasts");
    document.body.appendChild(stack);
    return stack;
  }

  function show(message, opts) {
    opts = opts || {};
    const type = QR_TOAST_TAGS[opts.type] ? opts.type : "signal";

    const toast = el("div", "qr-toast");
    toast.dataset.type = type;

    const tag = el("span", "qr-toast-tag", { textContent: QR_TOAST_TAGS[type] });
    const label = el("span", "qr-toast-msg", { textContent: message });
    toast.appendChild(tag);
    toast.appendChild(label);

    if (opts.progress) toast.appendChild(el("span", "qr-toast-scan"));

    let dismissTimer = null;
    let removed = false;

    function remove() {
      if (removed) return;
      removed = true;
      clearTimeout(dismissTimer);
      toast.dataset.out = "1";
      setTimeout(() => toast.remove(), prefersReducedMotion() ? 0 : 160);
    }

    if (opts.action) {
      const actionBtn = createButton(opts.actionLabel || "RETRY", "ghost", "qr-btn-mini");
      actionBtn.addEventListener("click", () => {
        remove();
        opts.action();
      });
      toast.appendChild(actionBtn);
    }

    container().appendChild(toast);
    requestAnimationFrame(() => {
      toast.dataset.in = "1";
    });

    // A toast with an action button never auto-dismisses; the caller owns it.
    if (!opts.action && opts.duration !== 0) {
      dismissTimer = setTimeout(remove, opts.duration || 3000);
    }

    return {
      element: toast,
      remove: remove,
      setMessage: function (text) {
        label.textContent = text;
      },
      setState: function (nextType) {
        if (!QR_TOAST_TAGS[nextType]) return;
        toast.dataset.type = nextType;
        tag.textContent = QR_TOAST_TAGS[nextType];
      }
    };
  }

  return { show: show };
})();
