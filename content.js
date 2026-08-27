// === Container for top controls ===
const controlsContainer = document.createElement("div");
controlsContainer.style.position = "fixed";
controlsContainer.style.top = "8px";
controlsContainer.style.right = "8px";
controlsContainer.style.zIndex = "9999";
controlsContainer.style.display = "flex";
controlsContainer.style.flexDirection = "column";
controlsContainer.style.gap = "8px";
controlsContainer.style.alignItems = "stretch";
controlsContainer.style.padding = "10px 16px";
controlsContainer.style.background = "rgba(30, 30, 30, 0.98)";
controlsContainer.style.border = "1px solid #555";
controlsContainer.style.borderRadius = "12px";
controlsContainer.style.boxShadow = "0 2px 12px 0 rgba(0,0,0,0.35)";
controlsContainer.style.backdropFilter = "blur(8px)";
controlsContainer.style.userSelect = "none";
document.body.appendChild(controlsContainer);

// แถวปุ่มหลัก (แผงกางลงเป็นแนวตั้งเมื่อเปิดกล่อง template)
const controlsRow = document.createElement("div");
controlsRow.style.display = "flex";
controlsRow.style.gap = "12px";
controlsRow.style.alignItems = "center";
controlsContainer.appendChild(controlsRow);

// === Draggable functionality ===
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

controlsContainer.addEventListener("mousedown", (e) => {
  // Check if clicked element is a button or input
  const isClickable = e.target.tagName === "BUTTON" ||
                      e.target.tagName === "INPUT" ||
                      e.target.tagName === "LABEL" ||
                      e.target.tagName === "TEXTAREA" ||
                      e.target.tagName === "SELECT" ||
                      e.target.closest("label") !== null;

  if (!isClickable) {
    isDragging = true;
    dragOffsetX = e.clientX - controlsContainer.getBoundingClientRect().left;
    dragOffsetY = e.clientY - controlsContainer.getBoundingClientRect().top;
    controlsContainer.style.cursor = "grabbing";
    e.preventDefault();
  }
});

document.addEventListener("mousemove", (e) => {
  if (isDragging) {
    controlsContainer.style.right = "auto";
    controlsContainer.style.top = Math.max(0, e.clientY - dragOffsetY) + "px";
    controlsContainer.style.left = Math.max(0, e.clientX - dragOffsetX) + "px";
  }
}, { passive: true });

document.addEventListener("mouseup", () => {
  if (isDragging) {
    isDragging = false;
    controlsContainer.style.cursor = "grab";
  }
}, { passive: true });

// === Checkbox ในแผง ===
function createToggle(text, checked, title) {
  const container = document.createElement("div");
  container.style.display = "flex";
  container.style.alignItems = "center";
  container.style.gap = "8px";
  container.style.padding = "4px 8px";
  container.style.background = "rgba(60, 60, 60, 0.8)";
  container.style.borderRadius = "6px";
  container.style.border = "1px solid #666";
  if (title) container.title = title;

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.style.cursor = "pointer";
  input.style.width = "18px";
  input.style.height = "18px";
  input.style.accentColor = "#4CAF50";

  const label = document.createElement("label");
  label.innerText = text;
  label.style.cursor = "pointer";
  label.style.fontSize = "12px";
  label.style.color = "#e0e0e0";
  label.style.fontWeight = "500";
  label.style.userSelect = "none";
  label.style.margin = "0";
  label.style.whiteSpace = "nowrap";

  label.addEventListener("click", () => {
    input.click();
  });

  container.appendChild(input);
  container.appendChild(label);
  controlsRow.appendChild(container);
  return input;
}

// === Global toggle for including choices ===
const globalToggle = createToggle("Include Choices", true);

// === Auto-Fill: เอาคำตอบจากแท็บ AI กลับมาติ๊กให้ ===
const autoFillToggle = createToggle(
  "Auto-Fill",
  false,
  "เมื่อ AI ตอบเสร็จ ให้ติ๊กคำตอบในข้อสอบอัตโนมัติ (ไม่กด Submit ให้)"
);

autoFillToggle.addEventListener("change", () => {
  saveSettings({ autoFill: autoFillToggle.checked });
});

// === เก็บโจทย์ + ตัวเลือกของทุกข้อไว้เป็น object เดียวกัน ===
// ใช้ร่วมกันทั้งปุ่ม Copy, ปุ่ม Send to AI และการเติมคำตอบ
function collectChoices(root, selector) {
  const choices = [];
  root.querySelectorAll(selector).forEach(el => {
    const text = el.innerText.trim();
    if (!text) return;
    choices.push({
      el: el,
      input: el.querySelector("input[type=radio], input[type=checkbox]"),
      text: text
    });
  });
  return choices;
}

function collectQuestions() {
  const questions = [];

  // Target legend elements with Thai question text
  document.querySelectorAll("legend.response-fieldset-legend").forEach(legend => {
    const fieldset = legend.closest("fieldset");
    questions.push({
      kind: "legend",
      node: legend,
      questionText: legend.innerText.trim(),
      choices: fieldset ? collectChoices(fieldset, ".response-label.field-label") : []
    });
  });

  // Traditional Moodle formulation questions
  document.querySelectorAll(".formulation.clearfix").forEach(q => {
    const qtextDiv = q.querySelector(".qtext");
    if (!qtextDiv) return;

    const answerDiv = q.querySelector(".answer");
    questions.push({
      kind: "formulation",
      node: q,
      questionText: qtextDiv.innerText.trim(),
      choices: answerDiv ? collectChoices(answerDiv, ".d-flex.w-auto") : []
    });
  });

  // Open edX (BUU MOOC): โจทย์อยู่ใน <p> ก่อนหน้า .wrapper-problem-response
  document.querySelectorAll(".wrapper-problem-response").forEach(wrapper => {
    questions.push({
      kind: "wrapper",
      node: wrapper,
      questionText: findWrapperQuestionText(wrapper),
      choices: collectChoices(wrapper, ".response-label.field-label")
    });
  });

  return questions;
}

function findWrapperQuestionText(wrapper) {
  let node = wrapper.previousElementSibling;
  while (node) {
    const text = node.innerText.trim();
    if (text) return text;
    node = node.previousElementSibling;
  }
  return wrapper.getAttribute("aria-label") || "";
}

function buildQuestionText(question, idx, includeChoices) {
  let text = `คำถาม ${idx + 1}: ` + question.questionText;

  // แบบ formulation ต่อท้ายตัวเลือกดิบเสมอ (พฤติกรรมเดิม)
  if (question.kind === "formulation") {
    question.choices.forEach(choice => {
      text += "\n" + choice.text;
    });
    return text;
  }

  if (includeChoices && question.choices.length > 0) {
    text += "\n\nตัวเลือก:\n";
    question.choices.forEach((choice, i) => {
      text += `${i + 1}. ${choice.text}\n`;
    });
  }

  return text;
}

// เก็บครั้งเดียวตอนโหลด — ปุ่มรายข้อและการเติมคำตอบใช้ลำดับเดียวกันนี้
const questionList = collectQuestions();

function collectAllQuestions() {
  let allText = "";
  questionList.forEach((question, idx) => {
    allText += buildQuestionText(question, idx, globalToggle.checked) + "\n\n";
  });
  return allText;
}

// === ปุ่ม Copy All (อยู่ในคอนเทนเนอร์ top controls) ===
const copyAllBtn = document.createElement("button");
copyAllBtn.innerText = "📋 Copy All Questions";
copyAllBtn.type = "button"; // ป้องกันการ submit
copyAllBtn.style.padding = "8px 18px";
copyAllBtn.style.borderRadius = "6px";
copyAllBtn.style.background = "rgba(40, 130, 200, 0.9)";
copyAllBtn.style.color = "#fff";
copyAllBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.25)";
copyAllBtn.style.border = "1px solid #2196F3";
copyAllBtn.style.textShadow = "0 1px 2px #000a";
copyAllBtn.style.transition = "box-shadow 0.3s, background 0.3s, transform 0.15s";
copyAllBtn.style.cursor = "pointer";
copyAllBtn.style.fontSize = "13px";
copyAllBtn.style.fontWeight = "600";
copyAllBtn.style.whiteSpace = "nowrap";

copyAllBtn.addEventListener("mouseover", () => {
  copyAllBtn.style.background = "rgba(50, 150, 220, 0.95)";
  copyAllBtn.style.boxShadow = "0 4px 12px 0 rgba(0,0,0,0.35)";
});

copyAllBtn.addEventListener("mouseout", () => {
  copyAllBtn.style.background = "rgba(40, 130, 200, 0.9)";
  copyAllBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.25)";
});

controlsRow.appendChild(copyAllBtn);

copyAllBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(collectAllQuestions()).then(() => {
    copyAllBtn.innerText = "✅ คัดลอกทั้งหมดแล้ว!";
    setTimeout(() => copyAllBtn.innerText = "📋 Copy All Questions", 2000);
  });
});

// === ส่งคำถามเข้าช่องแชท AI ===
let currentTemplate = DEFAULT_TEMPLATE;

const sendAllBtn = document.createElement("button");
sendAllBtn.innerText = "🤖 Send to AI";
sendAllBtn.type = "button";
sendAllBtn.style.padding = "8px 18px";
sendAllBtn.style.borderRadius = "6px";
sendAllBtn.style.background = "rgba(120, 80, 200, 0.9)";
sendAllBtn.style.color = "#fff";
sendAllBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.25)";
sendAllBtn.style.border = "1px solid #8b5cf6";
sendAllBtn.style.textShadow = "0 1px 2px #000a";
sendAllBtn.style.transition = "box-shadow 0.3s, background 0.3s, transform 0.15s";
sendAllBtn.style.cursor = "pointer";
sendAllBtn.style.fontSize = "13px";
sendAllBtn.style.fontWeight = "600";
sendAllBtn.style.whiteSpace = "nowrap";

sendAllBtn.addEventListener("mouseover", () => {
  sendAllBtn.style.background = "rgba(140, 100, 220, 0.95)";
  sendAllBtn.style.boxShadow = "0 4px 12px 0 rgba(0,0,0,0.35)";
});

sendAllBtn.addEventListener("mouseout", () => {
  sendAllBtn.style.background = "rgba(120, 80, 200, 0.9)";
  sendAllBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.25)";
});

controlsRow.appendChild(sendAllBtn);

const targetSelect = document.createElement("select");
targetSelect.style.padding = "7px 10px";
targetSelect.style.borderRadius = "6px";
targetSelect.style.background = "rgba(60, 60, 60, 0.9)";
targetSelect.style.color = "#e0e0e0";
targetSelect.style.border = "1px solid #666";
targetSelect.style.cursor = "pointer";
targetSelect.style.fontSize = "12px";
targetSelect.style.fontWeight = "500";

Object.keys(AI_TARGETS).forEach(key => {
  const option = document.createElement("option");
  option.value = key;
  option.innerText = AI_TARGETS[key].label;
  targetSelect.appendChild(option);
});
targetSelect.value = DEFAULT_TARGET;

targetSelect.addEventListener("change", () => {
  saveSettings({ target: targetSelect.value });
});

controlsRow.appendChild(targetSelect);

const templateToggleBtn = document.createElement("button");
templateToggleBtn.innerText = "⚙";
templateToggleBtn.type = "button";
templateToggleBtn.title = "แก้ไข prompt template";
templateToggleBtn.style.padding = "7px 12px";
templateToggleBtn.style.borderRadius = "6px";
templateToggleBtn.style.background = "rgba(60, 60, 60, 0.9)";
templateToggleBtn.style.color = "#e0e0e0";
templateToggleBtn.style.border = "1px solid #666";
templateToggleBtn.style.cursor = "pointer";
templateToggleBtn.style.fontSize = "13px";
controlsRow.appendChild(templateToggleBtn);

// === ปุ่มเติมคำตอบล่าสุด (โผล่เมื่อหน้านี้มี cache) ===
// MOOC ไม่จำคำตอบให้จนกว่าจะกด Save/Submit เผลอ refresh แล้วคำตอบหาย
let cachedReply = null;

const refillBtn = document.createElement("button");
refillBtn.innerText = "♻ เติมคำตอบล่าสุด";
refillBtn.type = "button";
refillBtn.title = "เติมคำตอบชุดล่าสุดที่ AI ตอบไว้สำหรับหน้านี้";
refillBtn.style.display = "none";
refillBtn.style.padding = "7px 12px";
refillBtn.style.borderRadius = "6px";
refillBtn.style.background = "rgba(60, 60, 60, 0.9)";
refillBtn.style.color = "#e0e0e0";
refillBtn.style.border = "1px solid #666";
refillBtn.style.cursor = "pointer";
refillBtn.style.fontSize = "12px";
refillBtn.style.whiteSpace = "nowrap";
controlsRow.insertBefore(refillBtn, templateToggleBtn);

refillBtn.addEventListener("click", () => {
  if (cachedReply) fillAnswers(cachedReply);
});

function pageKey() {
  const problem = document.querySelector(".problems-wrapper[data-problem-id]");
  const id = problem ? problem.getAttribute("data-problem-id") : "";
  return id || location.pathname;
}

function formatAge(savedAt) {
  const minutes = Math.round((Date.now() - savedAt) / 60000);
  if (minutes < 1) return "เมื่อครู่";
  if (minutes < 60) return `${minutes} นาทีก่อน`;
  return `${Math.round(minutes / 60)} ชั่วโมงก่อน`;
}

loadAnswerCache(pageKey()).then(entry => {
  if (!entry || !entry.replyText) return;
  cachedReply = entry.replyText;
  refillBtn.innerText = `♻ เติมคำตอบล่าสุด (${formatAge(entry.savedAt)})`;
  refillBtn.style.display = "";
});

const templateBox = document.createElement("textarea");
templateBox.value = DEFAULT_TEMPLATE;
templateBox.spellcheck = false;
templateBox.style.display = "none";
templateBox.style.width = "320px";
templateBox.style.height = "110px";
templateBox.style.padding = "8px 10px";
templateBox.style.borderRadius = "6px";
templateBox.style.background = "rgba(20, 20, 20, 0.95)";
templateBox.style.color = "#e0e0e0";
templateBox.style.border = "1px solid #666";
templateBox.style.fontSize = "12px";
templateBox.style.fontFamily = "monospace";
templateBox.style.resize = "vertical";
templateBox.style.userSelect = "text";
controlsContainer.appendChild(templateBox);

templateToggleBtn.addEventListener("click", () => {
  templateBox.style.display = templateBox.style.display === "none" ? "block" : "none";
});

let templateSaveTimer = null;
templateBox.addEventListener("input", () => {
  currentTemplate = templateBox.value;
  clearTimeout(templateSaveTimer);
  templateSaveTimer = setTimeout(() => saveSettings({ template: currentTemplate }), 300);
});

// โหลดค่าที่บันทึกไว้ (async — แผงถูกวาดด้วยค่า default ไปก่อนแล้ว)
loadSettings().then(settings => {
  currentTemplate = settings.template;
  templateBox.value = settings.template;
  targetSelect.value = settings.target;
  autoFillToggle.checked = settings.autoFill;
});

function sendToAI(questionsText, button, idleLabel) {
  const target = targetSelect.value;
  let template = currentTemplate || DEFAULT_TEMPLATE;
  if (!template.includes("{{questions}}")) template += "\n\n{{questions}}";
  let prompt = template.replace("{{questions}}", questionsText);

  // Auto-Fill ต้องได้บรรทัดสรุปกลับมา จึงต่อคำสั่ง format ท้าย prompt
  if (autoFillToggle.checked && !prompt.includes("ANSWERS:")) {
    prompt += ANSWER_FORMAT_HINT;
  }

  // เปิดแท็บก่อน แบบ synchronous ขณะที่ user gesture ยังอยู่ —
  // ถ้า await ก่อนเปิด อาจโดน popup blocker
  window.open(AI_TARGETS[target].url, "_blank", "noopener");
  savePendingPrompt(prompt, target); // ฝั่ง inject รอ poll อยู่แล้ว จึงไม่ต้องกลัว race

  button.innerText = "✅ ส่งแล้ว!";
  setTimeout(() => button.innerText = idleLabel, 1500);
}

sendAllBtn.addEventListener("click", () => {
  sendToAI(collectAllQuestions(), sendAllBtn, "🤖 Send to AI");
});

// === ปุ่ม Copy / Send แยกแต่ละข้อ ===
function stylePillButton(button, background, borderColor) {
  button.type = "button";
  button.style.padding = "7px 14px";
  button.style.borderRadius = "120px";
  button.style.background = background;
  button.style.color = "#fff";
  button.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.18)";
  button.style.border = "1px solid " + borderColor;
  button.style.textShadow = "0 1px 2px #000a";
  button.style.backdropFilter = "blur(0.3px)";
  button.style.transition = "box-shadow 0.3s, background 0.3s";
  button.style.cursor = "pointer";
}

questionList.forEach((question, idx) => {
  const container = document.createElement("div");
  container.style.marginTop = "8px";
  container.style.display = "flex";
  container.style.gap = "8px";
  if (question.kind === "legend") container.style.marginLeft = "10px";
  if (question.kind === "wrapper") container.style.marginBottom = "8px";

  const copyLabel = question.kind === "legend" ? "📋 Copy with choice" : "📋 Copy ข้อนี้";

  const copyBtn = document.createElement("button");
  copyBtn.innerText = copyLabel;
  stylePillButton(copyBtn, "rgba(40, 40, 40, 0.95)", "#444");

  copyBtn.addEventListener("click", () => {
    const textToCopy = buildQuestionText(question, idx, globalToggle.checked);
    navigator.clipboard.writeText(textToCopy).then(() => {
      copyBtn.innerText = "✅ คัดลอกแล้ว!";
      setTimeout(() => copyBtn.innerText = copyLabel, 1500);
    });
  });

  const sendBtn = document.createElement("button");
  sendBtn.innerText = "🤖 Send to AI";
  stylePillButton(sendBtn, "rgba(90, 60, 150, 0.95)", "#8b5cf6");

  sendBtn.addEventListener("click", () => {
    sendToAI(buildQuestionText(question, idx, globalToggle.checked), sendBtn, "🤖 Send to AI");
  });

  container.appendChild(copyBtn);
  container.appendChild(sendBtn);

  if (question.kind === "legend") {
    question.node.parentElement.insertBefore(container, question.node.nextSibling);
  } else {
    question.node.appendChild(container);
  }
});

// === Auto-Fill: เติมคำตอบที่ได้จากแท็บ AI ===
function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[\s ]+/g, " ")
    .replace(/[.,;:!?()[\]{}"'`\-–—]/g, "")
    .trim();
}

// "3" / "ข้อ 3" / "C" / "ค" -> index ของตัวเลือก, -1 ถ้าแปลงไม่ได้
function resolveChoiceIndex(question, rawValue) {
  if (rawValue === undefined || rawValue === null) return -1;

  const value = String(rawValue).trim();
  const digits = value.match(/(\d+)/);
  if (digits) {
    const index = parseInt(digits[1], 10) - 1;
    if (index >= 0 && index < question.choices.length) return index;
  }

  const letter = value.match(/^[A-Za-z]$/);
  if (letter) {
    const index = letter[0].toUpperCase().charCodeAt(0) - 65;
    if (index >= 0 && index < question.choices.length) return index;
  }

  const thai = "กขคง".indexOf(value);
  if (thai >= 0 && thai < question.choices.length) return thai;

  return -1;
}

// ตัดคำตอบเป็นบล็อกต่อข้อ: บรรทัดที่ขึ้นต้นด้วย "คำถาม N", "ข้อ N" หรือ "N."
function splitAnswerBlocks(replyText) {
  const blocks = {};
  let current = null;

  replyText.split("\n").forEach(line => {
    const marker = line.match(/^\s*(?:\*\*)?(?:ข้อ\s*|คำถาม\s*)?(\d+)\s*[.):：]/);
    if (marker) {
      current = marker[1];
      if (!blocks[current]) blocks[current] = "";
    }
    if (current) blocks[current] += line + "\n";
  });

  return blocks;
}

// สำรอง: เทียบข้อความตัวเลือกกับบล็อกคำตอบ เลือกตัวที่ยาวที่สุดที่โผล่ในบล็อก
function matchChoiceByText(question, block) {
  if (!block) return -1;

  const haystack = normalizeText(block);
  let best = -1;
  let bestLength = 0;

  question.choices.forEach((choice, index) => {
    const needle = normalizeText(choice.text);
    if (needle.length < 2 || !haystack.includes(needle)) return;
    if (needle.length > bestLength) {
      best = index;
      bestLength = needle.length;
    }
  });

  return best;
}

function highlightChoice(el) {
  const previousOutline = el.style.outline;
  const previousRadius = el.style.borderRadius;
  el.style.outline = "2px solid #4CAF50";
  el.style.borderRadius = "6px";
  setTimeout(() => {
    el.style.outline = previousOutline;
    el.style.borderRadius = previousRadius;
  }, 3000);
}

function fillAnswers(replyText) {
  const answerMap = parseAnswerLine(replyText) || {};
  const blocks = splitAnswerBlocks(replyText);

  let filled = 0;
  const skipped = [];

  questionList.forEach((question, idx) => {
    const number = String(idx + 1);

    let choiceIndex = resolveChoiceIndex(question, answerMap[number]);
    if (choiceIndex < 0) choiceIndex = matchChoiceByText(question, blocks[number]);

    const choice = choiceIndex >= 0 ? question.choices[choiceIndex] : null;
    if (!choice || !choice.input) {
      skipped.push(number);
      return;
    }

    // ติ๊กเฉพาะ input ในตัวเลือกเท่านั้น — ไม่แตะปุ่ม Submit ของข้อสอบ
    choice.input.click();
    highlightChoice(choice.el);
    filled += 1;
  });

  let message = `เติมคำตอบแล้ว ${filled}/${questionList.length} ข้อ`;
  if (skipped.length > 0) {
    const shown = skipped.slice(0, 10).join(", ");
    message += ` (ข้ามข้อ ${shown}${skipped.length > 10 ? " ..." : ""})`;
  }
  message += " — ตรวจก่อนกด Submit เอง";
  showToast(message, null, 8000);

  if (filled > 0) {
    // เก็บคำตอบดิบไว้เติมซ้ำได้ ถ้าเผลอ refresh
    cachedReply = replyText;
    saveAnswerCache(pageKey(), replyText);
    refillBtn.innerText = "♻ เติมคำตอบล่าสุด (เมื่อครู่)";
    refillBtn.style.display = "";

    // หน่วงให้ XBlock รับค่า radio ครบก่อน แล้วค่อยให้ MOOC จำคำตอบไว้ที่ server
    setTimeout(saveQuizAnswers, 300);
  }
}

// กดปุ่ม Save ของข้อสอบ (คนละปุ่มกับ Submit และไม่กิน attempt)
function saveQuizAnswers() {
  const saveButtons = document.querySelectorAll("button.save.problem-action-btn");
  if (saveButtons.length === 0) return;

  saveButtons.forEach(button => button.click());
  showToast("กด Save ของข้อสอบให้แล้ว (ไม่ใช้ attempt)", null, 5000);
}

let isFilling = false;

async function tryFill() {
  if (isFilling || questionList.length === 0) return;
  isFilling = true;

  try {
    const settings = await loadSettings();
    if (!settings.autoFill) return;

    const pending = await consumeAnswers();
    if (!pending || !pending.replyText) return;

    fillAnswers(pending.replyText);
  } finally {
    isFilling = false;
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[ANSWERS_KEY] && changes[ANSWERS_KEY].newValue) {
    tryFill();
  }
});

// เผื่อคำตอบมาถึงตอนแท็บนี้ยังโหลดไม่เสร็จ
tryFill();
