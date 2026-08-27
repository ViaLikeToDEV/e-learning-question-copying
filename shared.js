// === Shared constants and storage helpers ===
// Loaded before both content.js (BUU MOOC) and ai-inject.js (AI chat sites).
// Content scripts in the same entry share one isolated-world scope, so these
// top-level bindings are visible to the script that follows.

const PENDING_KEY = "pendingPrompt"; // { text, target, createdAt }
const ANSWERS_KEY = "pendingAnswers"; // { replyText, target, createdAt }
const ANSWER_CACHE_KEY = "answerCache"; // { [pageKey]: { replyText, savedAt } }
const SETTINGS_KEY = "settings"; // { target, template, autoFill }
const PENDING_TTL_MS = 5 * 60 * 1000;
const ANSWERS_TTL_MS = 10 * 60 * 1000;
const ANSWER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ANSWER_CACHE_MAX = 20;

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

// textContent ไม่ต้องพึ่ง layout — ใช้ได้แม้แท็บอยู่เบื้องหลังหรือ node ถูกซ่อน
function readNodeText(node) {
  if (!node) return "";
  return node.textContent.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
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

// cache ต่างจาก consumeAnswers ตรงที่ไม่ลบทิ้ง และอยู่ได้ 24 ชม.
// มีไว้ให้เติมซ้ำได้หลังเผลอ refresh หน้า MOOC
async function saveAnswerCache(pageKey, replyText) {
  const stored = await chrome.storage.local.get(ANSWER_CACHE_KEY);
  const cache = stored[ANSWER_CACHE_KEY] || {};

  cache[pageKey] = { replyText: replyText, savedAt: Date.now() };

  const keys = Object.keys(cache);
  if (keys.length > ANSWER_CACHE_MAX) {
    keys
      .sort((a, b) => cache[a].savedAt - cache[b].savedAt)
      .slice(0, keys.length - ANSWER_CACHE_MAX)
      .forEach(key => delete cache[key]);
  }

  return chrome.storage.local.set({ [ANSWER_CACHE_KEY]: cache });
}

async function loadAnswerCache(pageKey) {
  const stored = await chrome.storage.local.get(ANSWER_CACHE_KEY);
  const entry = (stored[ANSWER_CACHE_KEY] || {})[pageKey];
  if (!entry) return null;
  if (Date.now() - entry.savedAt > ANSWER_CACHE_TTL_MS) return null;
  return entry;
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
  return {
    target: AI_TARGETS[settings.target] ? settings.target : DEFAULT_TARGET,
    template: typeof settings.template === "string" ? settings.template : DEFAULT_TEMPLATE,
    autoFill: settings.autoFill === true
  };
}

async function saveSettings(patch) {
  const current = await loadSettings();
  return chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign(current, patch) });
}

// ใช้ร่วมกันทั้งหน้า MOOC และหน้าเว็บ AI
// มีปุ่มในกล่องได้หนึ่งปุ่ม (onAction) — ถ้ามีปุ่ม toast จะไม่หายเอง
function showToast(message, onAction, durationMs, actionLabel) {
  const toast = document.createElement("div");
  toast.style.position = "fixed";
  toast.style.bottom = "20px";
  toast.style.right = "20px";
  toast.style.zIndex = "2147483647";
  toast.style.display = "flex";
  toast.style.alignItems = "center";
  toast.style.gap = "10px";
  toast.style.maxWidth = "420px";
  toast.style.padding = "10px 16px";
  toast.style.background = "rgba(30, 30, 30, 0.98)";
  toast.style.border = "1px solid #555";
  toast.style.borderRadius = "12px";
  toast.style.boxShadow = "0 2px 12px 0 rgba(0,0,0,0.35)";
  toast.style.color = "#e0e0e0";
  toast.style.fontSize = "13px";
  toast.style.fontWeight = "500";
  toast.style.fontFamily = "system-ui, sans-serif";

  const label = document.createElement("span");
  label.innerText = message;
  toast.appendChild(label);

  if (onAction) {
    const retryBtn = document.createElement("button");
    retryBtn.innerText = actionLabel || "ลองใหม่";
    retryBtn.type = "button";
    retryBtn.style.padding = "5px 12px";
    retryBtn.style.borderRadius = "6px";
    retryBtn.style.background = "rgba(40, 130, 200, 0.9)";
    retryBtn.style.color = "#fff";
    retryBtn.style.border = "1px solid #2196F3";
    retryBtn.style.cursor = "pointer";
    retryBtn.style.fontSize = "12px";
    retryBtn.style.whiteSpace = "nowrap";
    retryBtn.addEventListener("click", () => {
      toast.remove();
      onAction();
    });
    toast.appendChild(retryBtn);
  } else {
    setTimeout(() => toast.remove(), durationMs || 3000);
  }

  document.body.appendChild(toast);
  return toast;
}
