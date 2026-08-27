// === Shared constants and storage helpers ===
// Loaded before both content.js (BUU MOOC) and ai-inject.js (AI chat sites).
// Content scripts in the same entry share one isolated-world scope, so these
// top-level bindings are visible to the script that follows.

const PENDING_KEY = "pendingPrompt"; // { text, target, createdAt }
const ANSWERS_KEY = "pendingAnswers"; // { replyText, target, createdAt }
const SETTINGS_KEY = "settings"; // { target, template, autoFill, includeChoices, collapsed, panel }
const PENDING_TTL_MS = 5 * 60 * 1000;
const ANSWERS_TTL_MS = 10 * 60 * 1000;

const DEFAULT_TEMPLATE =
  "ตอบคำถามต่อไปนี้ เลือกคำตอบที่ถูกต้อง พร้อมเหตุผลสั้น ๆ\n\n{{questions}}";

const DEFAULT_TARGET = "chatgpt";

// ต่อท้าย prompt เมื่อเปิด Auto-Fill เพื่อให้คำตอบ parse กลับได้
const ANSWER_FORMAT_HINT =
  "\n\nปิดท้ายคำตอบด้วยบรรทัดสรุปเพียงบรรทัดเดียว รูปแบบนี้เท่านั้น " +
  "(ใช้เลขข้อ = เลขตัวเลือก):\nANSWERS: 1=2, 2=4, 3=1";

// selectors และ replySelectors คือส่วนที่มีโอกาสพังเมื่อเว็บ AI เปลี่ยน markup
// — patch ที่นี่ที่เดียว
const AI_TARGETS = {
  chatgpt: {
    label: "ChatGPT",
    url: "https://chatgpt.com/",
    hosts: ["chatgpt.com", "chat.openai.com"],
    selectors: ["#prompt-textarea", "div.ProseMirror[contenteditable='true']"],
    replySelectors: ["[data-message-author-role='assistant']"],
    streamingSelectors: ["button[data-testid='stop-button']"]
  },
  gemini: {
    label: "Gemini",
    url: "https://gemini.google.com/app",
    hosts: ["gemini.google.com"],
    selectors: [
      "rich-textarea .ql-editor[contenteditable='true']",
      ".ql-editor[contenteditable='true']"
    ],
    replySelectors: [
      "model-response .model-response-text",
      "message-content.model-response-text"
    ],
    streamingSelectors: ["button[aria-label*='Stop' i]", ".stop-icon"]
  },
  claude: {
    label: "Claude",
    url: "https://claude.ai/new",
    hosts: ["claude.ai"],
    selectors: ["div.ProseMirror[contenteditable='true']", "[contenteditable='true']"],
    replySelectors: [
      "div.font-claude-response",
      "[data-testid='assistant-message']",
      "div.font-claude-message"
    ],
    streamingSelectors: ["[data-is-streaming='true']", "button[aria-label*='Stop' i]"]
  }
};

// tag ที่ต้องนับเป็นคนละบรรทัด
const BLOCK_TAGS = new Set([
  "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DD", "DIV", "DL", "DT",
  "FIELDSET", "FIGCAPTION", "FIGURE", "FOOTER", "FORM", "H1", "H2", "H3",
  "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P", "PRE",
  "SECTION", "TABLE", "TD", "TH", "TR", "UL"
]);

// ส่วนที่เป็น UI ของเว็บ ไม่ใช่เนื้อคำตอบ (ปุ่ม Copy ใต้ code block ฯลฯ)
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "BUTTON", "SVG"]);

// เดินเองแทน textContent เพราะ textContent ไม่ใส่ newline ให้ระหว่าง block —
// ChatGPT render ด้วย React ที่ไม่มี whitespace ระหว่าง <p> คำตอบทั้งก้อนจึง
// กลายเป็นบรรทัดเดียว ทำให้ตัวสำรองที่ตัดคำตอบเป็นบล็อกต่อข้อใช้งานไม่ได้เลย
// ไม่ใช้ innerText เพราะต้องพึ่ง layout — ใช้ไม่ได้ตอนแท็บอยู่เบื้องหลัง
function readNodeText(node) {
  if (!node) return "";

  const parts = [];

  (function walk(current) {
    if (current.nodeType === Node.TEXT_NODE) {
      parts.push(current.nodeValue);
      return;
    }
    if (current.nodeType !== Node.ELEMENT_NODE) return;

    const tag = current.tagName.toUpperCase();
    if (SKIP_TAGS.has(tag)) return;
    if (tag === "BR") {
      parts.push("\n");
      return;
    }

    const isBlock = BLOCK_TAGS.has(tag);
    if (isBlock) parts.push("\n");
    current.childNodes.forEach(walk);
    if (isBlock) parts.push("\n");
  })(node);

  return parts
    .join("")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function savePendingPrompt(text, target) {
  return chrome.storage.local.set({
    [PENDING_KEY]: { text: text, target: target, createdAt: Date.now() }
  });
}

// Reads the pending prompt and removes it, so a page refresh never re-injects.
// Returns null when there is nothing pending or it has expired.
async function consumePendingPrompt() {
  const stored = await chrome.storage.local.get(PENDING_KEY);
  const pending = stored[PENDING_KEY];
  if (!pending) return null;

  await chrome.storage.local.remove(PENDING_KEY);

  if (Date.now() - pending.createdAt > PENDING_TTL_MS) return null;
  return pending;
}

function saveAnswers(replyText, target) {
  return chrome.storage.local.set({
    [ANSWERS_KEY]: { replyText: replyText, target: target, createdAt: Date.now() }
  });
}

// อ่านแล้วลบทิ้งเหมือน consumePendingPrompt กันเติมคำตอบซ้ำตอนรีเฟรช
async function consumeAnswers() {
  const stored = await chrome.storage.local.get(ANSWERS_KEY);
  const pending = stored[ANSWERS_KEY];
  if (!pending) return null;

  await chrome.storage.local.remove(ANSWERS_KEY);

  if (Date.now() - pending.createdAt > ANSWERS_TTL_MS) return null;
  return pending;
}

// "ANSWERS: 1=2, 2=4" -> { "1": "2", "2": "4" } ; ไม่เจอบรรทัดสรุปคืน null
function parseAnswerLine(text) {
  if (!text) return null;

  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].match(/ANSWERS?\s*[:：]\s*(.+)/i);
    if (!line) continue;

    const pairs = {};
    const pairPattern = /(\d+)\s*[=:.)]\s*([^\s,;]+)/g;
    let match;
    while ((match = pairPattern.exec(line[1])) !== null) {
      pairs[match[1]] = match[2];
    }
    if (Object.keys(pairs).length > 0) return pairs;
  }

  return null;
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const settings = stored[SETTINGS_KEY] || {};
  const panel = settings.panel;
  const hasPanel = panel && typeof panel.x === "number" && typeof panel.y === "number";

  return {
    target: AI_TARGETS[settings.target] ? settings.target : DEFAULT_TARGET,
    template: typeof settings.template === "string" ? settings.template : DEFAULT_TEMPLATE,
    autoFill: settings.autoFill === true,
    includeChoices: settings.includeChoices !== false, // default on
    collapsed: settings.collapsed === true,
    panel: hasPanel ? { x: panel.x, y: panel.y } : null // null = never dragged
  };
}

async function saveSettings(patch) {
  const current = await loadSettings();
  return chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign(current, patch) });
}

// ใช้ร่วมกันทั้งหน้า MOOC และหน้าเว็บ AI
// มีปุ่มในกล่องได้หนึ่งปุ่ม (onAction) — ถ้ามีปุ่ม toast จะไม่หายเอง
// type: "signal" (สำเร็จ) | "standby" (กำลังรอ) | "alert" (ผิดพลาด)
// คืน handle { remove, setMessage, setState } — ดู Toasts ใน ui.js
function showToast(message, onAction, durationMs, actionLabel, type, progress) {
  return Toasts.show(message, {
    type: type || (onAction ? "standby" : "signal"),
    duration: onAction ? 0 : durationMs,
    action: onAction,
    actionLabel: actionLabel,
    progress: progress === true
  });
}
