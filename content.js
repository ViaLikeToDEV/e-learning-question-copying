// === BUU MOOC: collect questions, relay them to an AI chat, fill answers back ===

injectStyles();

// เคยมีฟีเจอร์จำคำตอบไว้เติมซ้ำหลัง refresh — เลิกใช้แล้ว เก็บกวาดของเก่าที่ค้างอยู่
chrome.storage.local.remove("answerCache");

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

// Open edX dropdown problems (<select> ที่มี option ให้เลือก) — option ตัวแรก
// เป็น placeholder "Select an option" ต้องตัดทิ้ง ไม่งั้นเลขตัวเลือกเลื่อนไปหนึ่ง
function collectSelectChoices(select) {
  const choices = [];
  Array.prototype.forEach.call(select.options, option => {
    if (option.value.indexOf("dummy_default") >= 0) return;
    // ใช้ textContent ไม่ใช่ innerText — <option> ไม่ถูก render จึงไม่มี innerText
    const text = option.textContent.trim();
    if (!text) return;
    choices.push({
      el: select,
      input: null,
      select: select,
      value: option.value,
      text: text
    });
  });
  return choices;
}

// เก็บทุกแบบในครั้งเดียว "ตามลำดับใน DOM" — เลข คำถาม N ต้องตรงกับ ข้อ N บนหน้าจอ
// ไม่งั้นคำตอบที่ AI ส่งกลับมาจะไปลงผิดข้อ
function collectQuestions() {
  const questions = [];

  const nodes = document.querySelectorAll(
    ".wrapper-problem-response, .formulation.clearfix, legend.response-fieldset-legend"
  );

  nodes.forEach(node => {
    // legend ที่อยู่ในกล่องอื่นคือข้อเดียวกับกล่องนั้น — เก็บซ้ำจะได้ข้อผี
    if (node.tagName === "LEGEND") {
      if (node.closest(".wrapper-problem-response, .formulation.clearfix")) return;

      const fieldset = node.closest("fieldset");
      questions.push({
        kind: "legend",
        node: node,
        questionText: node.innerText.trim(),
        choices: fieldset ? collectChoices(fieldset, ".response-label.field-label") : []
      });
      return;
    }

    // Traditional Moodle formulation questions
    if (node.classList.contains("formulation")) {
      const qtextDiv = node.querySelector(".qtext");
      if (!qtextDiv) return;

      const answerDiv = node.querySelector(".answer");
      questions.push({
        kind: "formulation",
        node: node,
        questionText: qtextDiv.innerText.trim(),
        choices: answerDiv ? collectChoices(answerDiv, ".d-flex.w-auto") : []
      });
      return;
    }

    // Open edX (BUU MOOC): .wrapper-problem-response
    // แบบ dropdown: หนึ่ง <select> = หนึ่งข้อ (บาง problem มีหลายช่องในกล่องเดียว)
    const selects = node.querySelectorAll("select");
    if (selects.length > 0) {
      selects.forEach(select => {
        questions.push({
          kind: "select",
          node: select.closest(".inputtype") || node,
          questionText: findSelectQuestionText(node, select),
          choices: collectSelectChoices(select)
        });
      });
      return;
    }

    questions.push({
      kind: "wrapper",
      node: node,
      questionText: findWrapperQuestionText(node),
      choices: collectChoices(node, ".response-label.field-label")
    });
  });

  return questions;
}

// โจทย์แบบ choicegroup: คำสั่งอยู่ใน <p> ต้น wrapper ตัวโจทย์อยู่ใน <legend>
// ถ้าไม่มีทั้งคู่ค่อยไล่หา element ก่อนหน้า wrapper
function findWrapperQuestionText(wrapper) {
  const parts = [];

  const intro = wrapper.querySelector(":scope > p");
  if (intro && intro.innerText.trim()) parts.push(intro.innerText.trim());

  const legend = wrapper.querySelector("legend.response-fieldset-legend");
  if (legend && legend.innerText.trim()) parts.push(legend.innerText.trim());

  if (parts.length === 0) {
    let node = wrapper.previousElementSibling;
    while (node) {
      const text = node.innerText.trim();
      if (text) {
        parts.push(text);
        break;
      }
      node = node.previousElementSibling;
    }
  }

  return parts.join("\n") || wrapper.getAttribute("aria-label") || "";
}

// แบบ dropdown: คำสั่ง (ภาษาไทย) อยู่ใน <p> ใน wrapper ส่วนตัวโจทย์จริงอยู่ใน
// <label class="problem-group-label"> ของ select นั้น — ต้องเอามาทั้งคู่ ไม่งั้น AI
// เห็นแค่คำสั่งลอย ๆ ตอบไม่ได้
function findSelectQuestionText(wrapper, select) {
  const parts = [];

  const intro = wrapper.querySelector(":scope > p");
  if (intro && intro.innerText.trim()) parts.push(intro.innerText.trim());
  if (parts.length === 0) parts.push(findWrapperQuestionText(wrapper));

  const box = select.closest(".inputtype") || wrapper;
  const label =
    box.querySelector("label.problem-group-label") ||
    box.querySelector("label[for='" + select.id + "']");
  if (label && label.innerText.trim()) parts.push(label.innerText.trim());

  return parts.filter(Boolean).join("\n");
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
    allText += buildQuestionText(question, idx, includeChoicesToggle.checked) + "\n\n";
  });
  return allText;
}

// === แผงควบคุม ===

const panel = el("div", "qr-root qr-panel");
panel.dataset.collapsed = "0";
panel.dataset.ready = "0";
panel.dataset.animating = "0";
const shell = el("div", "qr-shell");
panel.appendChild(shell);

// --- header (ทั้งแถบคือที่จับลาก) ---
const head = el("div", "qr-head", { tabIndex: 0 });
head.setAttribute("aria-label", "Quiz Relay — ลากเพื่อย้าย หรือกดลูกศรเพื่อขยับทีละก้าว");
const grip = el("span", "qr-grip");
grip.setAttribute("aria-hidden", "true");
head.appendChild(grip);
head.appendChild(el("span", "qr-title", { textContent: "Quiz Relay" }));

const headCount = el("span", "qr-head-count", { textContent: String(questionList.length) });
head.appendChild(headCount);

const collapseBtn = el("button", "qr-icon-btn qr-collapse", { type: "button", textContent: "⌃" });
collapseBtn.title = "ย่อ / กางแผง";
collapseBtn.setAttribute("aria-expanded", "true");
head.appendChild(collapseBtn);
shell.appendChild(head);

// --- ตัวแผง (ย่อได้ทั้งก้อน) ---
const bodyFold = createFold();
bodyFold.open(true);
shell.appendChild(bodyFold.root);
const body = bodyFold.inner;

// --- signal strip: บอกจำนวนข้อ ปลายทาง และสถานะการรับส่ง ---
const strip = el("div", "qr-strip");
strip.dataset.state = "idle";
const stripCount = el("span", "qr-strip-count");
strip.appendChild(stripCount);
strip.appendChild(el("span", "qr-strip-line"));

const targetSelect = el("select", "qr-channel");
targetSelect.title = "เลือกเว็บ AI ปลายทาง";
Object.keys(AI_TARGETS).forEach(key => {
  targetSelect.appendChild(el("option", null, { value: key, textContent: AI_TARGETS[key].label }));
});
targetSelect.value = DEFAULT_TARGET;
strip.appendChild(targetSelect);
body.appendChild(strip);

let stripResetTimer = null;

// state: "idle" | "send" | "wait" | "recv"
function setStripState(state, holdMs) {
  clearTimeout(stripResetTimer);

  // ต้องล้างค่าก่อนแล้วบังคับ reflow ไม่งั้น animation เดิมไม่เริ่มรอบใหม่
  strip.dataset.state = "idle";
  void strip.offsetWidth;
  strip.dataset.state = state;

  if (holdMs) stripResetTimer = setTimeout(() => (strip.dataset.state = "idle"), holdMs);
}

// --- ปุ่มหลัก ---
const actions = el("div", "qr-actions");
const copyAllBtn = createButton("Copy all", "ghost");
copyAllBtn.title = "คัดลอกทุกข้อในหน้านี้ไปยังคลิปบอร์ด";
const sendAllBtn = createButton("Send to ChatGPT", "primary");
sendAllBtn.title = "เปิดแท็บ AI แล้ววางคำถามทุกข้อลงในช่องแชท";
actions.appendChild(copyAllBtn);
actions.appendChild(sendAllBtn);
body.appendChild(actions);

// --- สวิตช์ ---
const switches = el("div", "qr-switches");
const includeChoices = createSwitch(
  "Include choices",
  true,
  "ต่อท้ายตัวเลือกของแต่ละข้อไปกับคำถามด้วย"
);
const autoFill = createSwitch(
  "Auto-fill answers",
  false,
  "เมื่อ AI ตอบเสร็จ ให้ติ๊กคำตอบในข้อสอบอัตโนมัติ (ไม่กด Submit ให้)"
);
switches.appendChild(includeChoices.root);
switches.appendChild(autoFill.root);
body.appendChild(switches);

const includeChoicesToggle = includeChoices.input;
const autoFillToggle = autoFill.input;

// --- prompt template ---
const disclosure = el("div", "qr-disclosure");
const templateHead = el("button", "qr-disc-head", { type: "button" });
templateHead.setAttribute("aria-expanded", "false");
templateHead.appendChild(el("span", null, { textContent: "Prompt template" }));
templateHead.appendChild(el("span", "qr-chev", { textContent: "⌄" }));

const templateFold = createFold("qr-template-wrap");
const templateBox = el("textarea", "qr-textarea", {
  value: DEFAULT_TEMPLATE,
  spellcheck: false
});
templateFold.inner.appendChild(templateBox);

disclosure.appendChild(templateHead);
disclosure.appendChild(templateFold.root);
body.appendChild(disclosure);

document.body.appendChild(panel);

// === ตำแหน่งแผง + การลาก ===
const drag = makeDraggable(panel, head, {
  margin: 12,
  onCommit: position => saveSettings({ panel: position })
});
drag.resetToDefault();

collapseBtn.addEventListener("click", () => {
  const collapsed = panel.dataset.collapsed === "1";
  panel.dataset.collapsed = collapsed ? "0" : "1";
  collapseBtn.setAttribute("aria-expanded", collapsed ? "true" : "false");
  bodyFold.open(collapsed);
  saveSettings({ collapsed: !collapsed });

  // ความสูงเพิ่งเปลี่ยน — ดึงกลับเข้าจอถ้ากางแล้วล้น
  setTimeout(drag.reflow, 260);
});

templateHead.addEventListener("click", () => {
  const open = !templateFold.isOpen();
  templateFold.open(open);
  templateHead.setAttribute("aria-expanded", open ? "true" : "false");
  setTimeout(drag.reflow, 260);
});

// === สถานะเริ่มต้นของ strip ===
function channelLabel() {
  return AI_TARGETS[targetSelect.value].label;
}

function refreshStrip() {
  if (questionList.length === 0) {
    strip.dataset.empty = "1";
    stripCount.textContent = "No questions on this page";
    return;
  }
  strip.dataset.empty = "0";
  stripCount.textContent = questionList.length + (questionList.length === 1 ? " question" : " questions");
}

function refreshSendLabel() {
  setButtonLabel(sendAllBtn, "Send to " + channelLabel());
}

refreshStrip();
refreshSendLabel();

if (questionList.length === 0) {
  copyAllBtn.disabled = true;
  sendAllBtn.disabled = true;
}

// === โหลดค่าที่บันทึกไว้ แล้วค่อยเผยแผง (กันค่า default กระพริบ) ===
let currentTemplate = DEFAULT_TEMPLATE;
let restored = false; // เคยลากไว้แล้วหรือยัง — ตัดสินว่าจะ reflow หรือรีเซ็ตมุมขวาบน

loadSettings().then(settings => {
  currentTemplate = settings.template;
  templateBox.value = settings.template;
  targetSelect.value = settings.target;
  autoFillToggle.checked = settings.autoFill;
  includeChoicesToggle.checked = settings.includeChoices;
  refreshSendLabel();

  if (settings.collapsed) {
    panel.dataset.collapsed = "1";
    collapseBtn.setAttribute("aria-expanded", "false");
    bodyFold.open(false);
  }

  if (settings.panel) {
    drag.setPosition(settings.panel.x, settings.panel.y, false);
    restored = true;
  }
}).finally(() => {
  // อ่าน settings ไม่ได้ก็ยังต้องเห็นแผง — ไม่งั้นค้างที่ opacity 0
  panel.dataset.ready = "1";

  // วัดอีกรอบหลัง layout นิ่ง: ตอนสคริปต์รันครั้งแรกความกว้างหน้าต่างอาจยัง
  // ไม่ใช่ค่าจริง ทำให้แผงไปโผล่กลางจอหรือเลยขอบ
  requestAnimationFrame(() => {
    if (restored) drag.reflow();
    else drag.resetToDefault();
  });
});

targetSelect.addEventListener("change", () => {
  refreshSendLabel();
  saveSettings({ target: targetSelect.value });
});

autoFillToggle.addEventListener("change", () => {
  saveSettings({ autoFill: autoFillToggle.checked });
});

includeChoicesToggle.addEventListener("change", () => {
  saveSettings({ includeChoices: includeChoicesToggle.checked });
});

let templateSaveTimer = null;
templateBox.addEventListener("input", () => {
  currentTemplate = templateBox.value;
  clearTimeout(templateSaveTimer);
  templateSaveTimer = setTimeout(() => saveSettings({ template: currentTemplate }), 300);
});

// === คัดลอก / ส่งทั้งหน้า ===
copyAllBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(collectAllQuestions()).then(() => {
    flashButton(copyAllBtn, "Copied", 1800);
  });
});

function sendToAI(questionsText, button) {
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

  // เปิด Auto-Fill = แผงนี้กำลังรอคำตอบกลับ จึงให้ strip วิ่งค้างไว้
  if (autoFillToggle.checked) setStripState("wait");
  else setStripState("send", 900);

  flashButton(button, "Sent", 1500);
}

sendAllBtn.addEventListener("click", () => {
  sendToAI(collectAllQuestions(), sendAllBtn);
});

// === ปุ่ม Copy / Send แยกแต่ละข้อ ===
questionList.forEach((question, idx) => {
  const row = el("div", "qr-root qr-qrow");
  if (question.kind === "legend") row.style.marginLeft = "10px";
  if (question.kind === "wrapper" || question.kind === "select") row.style.marginBottom = "8px";

  const copyLabel = question.kind === "legend" ? "Copy with choices" : "Copy";

  const copyBtn = createButton(copyLabel, "ghost", "qr-btn-mini");
  copyBtn.title = "คัดลอกข้อนี้ไปยังคลิปบอร์ด";
  copyBtn.addEventListener("click", () => {
    const textToCopy = buildQuestionText(question, idx, includeChoicesToggle.checked);
    navigator.clipboard.writeText(textToCopy).then(() => {
      flashButton(copyBtn, "Copied", 1500);
    });
  });

  const sendBtn = createButton("Send ▸", "ghost", "qr-btn-mini");
  sendBtn.title = "ส่งเฉพาะข้อนี้ไปยังเว็บ AI";
  sendBtn.addEventListener("click", () => {
    sendToAI(buildQuestionText(question, idx, includeChoicesToggle.checked), sendBtn);
  });

  row.appendChild(copyBtn);
  row.appendChild(sendBtn);

  if (question.kind === "legend") {
    question.node.parentElement.insertBefore(row, question.node.nextSibling);
  } else {
    question.node.appendChild(row);
  }
});

// === Auto-Fill: เติมคำตอบที่ได้จากแท็บ AI ===
function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[\s ]+/g, " ")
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

  // "B", "B.", "(C)" — แบบ dropdown ตัวเลือกกำกับด้วย A-I อยู่แล้ว AI จึงมักตอบเป็นตัวอักษร
  const letter = value.match(/^\(?([A-Za-z])(?=[).:\s]|$)/);
  if (letter) {
    const index = letter[1].toUpperCase().charCodeAt(0) - 65;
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

// ไล่ทีละข้อตามลำดับ ให้เห็นว่าคำตอบถูกเติมข้อไหนบ้าง
function highlightChoice(el, order) {
  setTimeout(() => {
    el.classList.add("qr-hit");
    setTimeout(() => el.classList.remove("qr-hit"), 2900);
  }, prefersReducedMotion() ? 0 : order * 60);
}

// เติมคำตอบหนึ่งข้อ — คืน false ถ้าเติมไม่ได้ (ตัวเลือกไม่มี input/select)
// ไม่แตะปุ่ม Submit ของข้อสอบไม่ว่ากรณีใด
function applyChoice(choice) {
  if (choice.select) {
    choice.select.value = choice.value;
    if (choice.select.value !== choice.value) return false;

    // edX ผูก handler ไว้กับ change (ผ่าน jQuery) — ต้อง dispatch เอง
    // เพราะการตั้ง .value ด้วยสคริปต์ไม่ยิง event ให้
    choice.select.dispatchEvent(new Event("input", { bubbles: true }));
    choice.select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  if (choice.input) {
    choice.input.click();
    return true;
  }

  return false;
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
    if (!choice || !applyChoice(choice)) {
      skipped.push(number);
      return;
    }

    highlightChoice(choice.el, filled);
    filled += 1;
  });

  setStripState("recv", 2000);

  let message = `เติมคำตอบแล้ว ${filled}/${questionList.length} ข้อ`;
  if (skipped.length > 0) {
    const shown = skipped.slice(0, 10).join(", ");
    message += ` (ข้ามข้อ ${shown}${skipped.length > 10 ? " ..." : ""})`;
  }
  message += " — กด Save ของข้อสอบเอง แล้วค่อย Submit";
  showToast(message, null, 8000, null, skipped.length > 0 ? "standby" : "signal");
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
