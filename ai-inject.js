// === ใส่ข้อความที่ส่งมาจากหน้า MOOC ลงในช่องแชทของ AI ===
// ไม่กดส่งให้ — ผู้ใช้ตรวจแล้วกด Enter เอง
// เมื่อเปิด Auto-Fill: หลังใส่ prompt แล้วจะเฝ้าดูคำตอบจนพิมพ์จบ
// แล้วส่งข้อความดิบกลับไปให้หน้า MOOC ผ่าน chrome.storage

const COMPOSER_WAIT_MS = 15000;
const COMPOSER_POLL_MS = 200;

const REPLY_WAIT_MS = 5 * 60 * 1000; // เผื่อผู้ใช้นั่งแก้ prompt ก่อนกดส่ง
const REPLY_POLL_MS = 500;
const REPLY_STABLE_READS = 3; // อ่านได้ค่าเดิม 3 ครั้งติด (~1.5 วิ) = พิมพ์จบ

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function findTargetKeyForHost() {
  const host = location.hostname;
  for (const key of Object.keys(AI_TARGETS)) {
    if (AI_TARGETS[key].hosts.some(h => host === h || host.endsWith("." + h))) {
      return key;
    }
  }
  return null;
}

function isVisible(el) {
  return el && el.offsetParent !== null && el.getClientRects().length > 0;
}

function queryComposer(target) {
  const selectors = target.selectors.concat(["[contenteditable='true']", "textarea"]);
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (isVisible(el) && !el.disabled && !el.readOnly) return el;
    }
  }
  return null;
}

// ช่องแชททั้งสามเว็บถูก mount หลัง auth/hydration จึงต้องรอ
function waitForComposer(target) {
  return new Promise(resolve => {
    const found = queryComposer(target);
    if (found) return resolve(found);

    let done = false;
    const finish = el => {
      if (done) return;
      done = true;
      clearInterval(poller);
      clearTimeout(deadline);
      observer.disconnect();
      resolve(el);
    };

    const check = () => {
      const el = queryComposer(target);
      if (el) finish(el);
    };

    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    const poller = setInterval(check, COMPOSER_POLL_MS);
    const deadline = setTimeout(() => finish(null), COMPOSER_WAIT_MS);
  });
}

function readComposer(el) {
  return (el.tagName === "TEXTAREA" ? el.value : el.innerText).trim();
}

function setNativeTextareaValue(el, text) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value"
  ).set;
  setter.call(el, text);
}

// ไล่วิธีจากเบาไปหนัก จนกว่าช่องแชทจะมีข้อความ
function injectText(el, text) {
  el.focus();

  // 1) execCommand ผ่าน beforeinput — ProseMirror (ChatGPT, Claude)
  //    และ Quill (Gemini) รับได้ถูกต้อง
  try {
    document.execCommand("insertText", false, text);
  } catch (e) {
    /* ไปวิธีถัดไป */
  }
  if (readComposer(el)) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  // 2) paste สังเคราะห์ — editor ทั้งสองตัวอ่านจาก event.clipboardData
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    el.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })
    );
  } catch (e) {
    /* ไปวิธีถัดไป */
  }
  if (readComposer(el)) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  // 3) textarea ธรรมดาเท่านั้น
  if (el.tagName === "TEXTAREA") {
    setNativeTextareaValue(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return !!readComposer(el);
  }

  return false;
}

// === เฝ้าดูคำตอบของ AI ===
function queryReplies(target) {
  for (const selector of target.replySelectors) {
    const nodes = document.querySelectorAll(selector);
    if (nodes.length > 0) return Array.from(nodes);
  }
  return [];
}

// รอข้อความตอบใหม่ (เกิน baseline) แล้วรอจนข้อความนิ่ง = สตรีมจบ
async function watchForReply(target) {
  const baseline = queryReplies(target).length;
  const deadline = Date.now() + REPLY_WAIT_MS;

  let lastText = "";
  let sameReads = 0;

  while (Date.now() < deadline) {
    await sleep(REPLY_POLL_MS);

    const replies = queryReplies(target);
    if (replies.length <= baseline) continue;

    const text = replies[replies.length - 1].innerText.trim();
    if (!text) continue;

    if (text === lastText) {
      sameReads += 1;
      if (sameReads >= REPLY_STABLE_READS) return text;
    } else {
      lastText = text;
      sameReads = 1;
    }
  }

  return null;
}

async function collectReply(targetKey) {
  const target = AI_TARGETS[targetKey];
  const reply = await watchForReply(target);

  if (!reply) {
    showToast("ไม่พบคำตอบจาก AI (หมดเวลารอ)", () => collectReply(targetKey));
    return;
  }

  await saveAnswers(reply, targetKey);
  showToast("ส่งคำตอบกลับไปหน้า MOOC แล้ว", null, 5000);
}

async function attemptInjection(targetKey, text) {
  const target = AI_TARGETS[targetKey];
  const composer = await waitForComposer(target);

  if (!composer) {
    showToast("ไม่พบช่องแชท (ยังไม่ได้ล็อกอิน?)", () => attemptInjection(targetKey, text));
    return;
  }

  if (!injectText(composer, text)) {
    showToast("ใส่ข้อความไม่สำเร็จ", () => attemptInjection(targetKey, text));
    return;
  }

  const settings = await loadSettings();
  if (settings.autoFill) {
    showToast("ใส่คำถามแล้ว — กด Enter เพื่อส่ง แล้วรอคำตอบ", null, 5000);
    collectReply(targetKey);
  } else {
    showToast("ใส่คำถามแล้ว — กด Enter เพื่อส่ง");
  }
}

(async () => {
  const targetKey = findTargetKeyForHost();
  if (!targetKey) return;

  const pending = await consumePendingPrompt();
  if (!pending || !pending.text) return;

  // เก็บข้อความไว้ใน closure — key ใน storage ถูกลบไปแล้ว ปุ่มลองใหม่จึงยังใช้ได้
  attemptInjection(targetKey, pending.text);
})();
