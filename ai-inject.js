// === ใส่ข้อความที่ส่งมาจากหน้า MOOC ลงในช่องแชทของ AI ===
// ไม่กดส่งให้ — ผู้ใช้ตรวจแล้วกด Enter เอง
// เมื่อเปิด Auto-Fill: หลังใส่ prompt แล้วจะเฝ้าดูคำตอบจนพิมพ์จบ
// แล้วส่งข้อความดิบกลับไปให้หน้า MOOC ผ่าน chrome.storage

const COMPOSER_WAIT_MS = 15000;
const COMPOSER_POLL_MS = 200;

const REPLY_WAIT_MS = 15 * 60 * 1000; // เผื่อผู้ใช้นั่งแก้ prompt ก่อนกดส่ง
const REPLY_IDLE_MS = 2000; // สำรอง: ไม่มีอะไรขยับ 2 วิ = พิมพ์จบ
const REPLY_SETTLE_MS = 900; // รอข้อความนิ่ง หลังสัญญาณกำลังพิมพ์หายไป
const REPLY_HEARTBEAT_MS = 1000; // ตัวสำรองของ MutationObserver (ถูก throttle ได้)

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

// เว็บ AI กำลังพิมพ์อยู่ไหม (ปุ่ม Stop / data-is-streaming)
function isStreaming(target) {
  return (target.streamingSelectors || []).some(
    selector => document.querySelector(selector) !== null
  );
}

function lastReplyText(target) {
  const replies = queryReplies(target);
  if (replies.length === 0) return "";
  return readNodeText(replies[replies.length - 1]);
}

let activeWatch = null; // ให้ปุ่ม "ดึงคำตอบตอนนี้" สั่งจบได้

// MutationObserver เป็นตัวขับหลัก จึงยังทำงานเมื่อผู้ใช้สลับไปแท็บอื่น
// (setInterval ในแท็บพื้นหลังถูก Chrome throttle เหลือ ~1 ครั้ง/นาที)
// onState(name) ถูกเรียกครั้งเดียวตอน AI เริ่มพิมพ์ — ใช้อัปเดตข้อความสถานะ
function watchForReply(target, onState) {
  return new Promise(resolve => {
    // baseline เป็น "ข้อความ" ไม่ใช่จำนวน node เพราะเว็บ AI unmount
    // ข้อความที่เลื่อนพ้นจอ ทำให้จำนวนลดกลับได้
    const baselineText = lastReplyText(target);

    let bestText = "";
    let sawStreaming = false;
    let lastChangeAt = Date.now();
    let deadline = Date.now() + REPLY_WAIT_MS;
    let done = false;
    let settleTimer = null;

    const finish = value => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearInterval(heartbeat);
      clearTimeout(settleTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      activeWatch = null;
      resolve(value || null);
    };

    const check = () => {
      if (done) return;

      const text = lastReplyText(target);
      // เก็บข้อความที่ยาวที่สุด เผื่อ node ถูก unmount กลางทาง
      if (text && text !== baselineText && text.length > bestText.length) {
        bestText = text;
        lastChangeAt = Date.now();
      }

      if (isStreaming(target)) {
        if (!sawStreaming && onState) onState("streaming");
        sawStreaming = true;
        lastChangeAt = Date.now();
        deadline = Date.now() + REPLY_WAIT_MS; // เริ่มพิมพ์แล้ว ต่ออายุให้
        return;
      }

      // เคยเห็นสัญญาณกำลังพิมพ์ แล้วหายไป — ยังจบไม่ได้ทันที
      // ChatGPT เอาปุ่ม Stop ออกตั้งแต่ stream จบฝั่ง server ทั้งที่ยัง render
      // ก้อนสุดท้ายไม่เสร็จ ถ้าคว้าข้อความตอนนั้นบรรทัด ANSWERS จะขาดท้าย
      // ผลคือข้อสุดท้ายไม่ถูกเติมทุกครั้ง — รอให้ข้อความหยุดยาวขึ้นก่อน
      if (sawStreaming && bestText) {
        if (Date.now() - lastChangeAt > REPLY_SETTLE_MS) return finish(bestText);

        // นัดเช็คเองตอนครบเวลา ไม่ต้องรอ heartbeat รอบถัดไป
        clearTimeout(settleTimer);
        settleTimer = setTimeout(check, REPLY_SETTLE_MS);
        return;
      }

      // สำรองเมื่อ selector ของสัญญาณพัง: ไม่มีอะไรขยับมาสักพัก
      if (bestText && Date.now() - lastChangeAt > REPLY_IDLE_MS) return finish(bestText);

      if (Date.now() > deadline) finish(bestText);
    };

    const onVisibilityChange = () => {
      if (!document.hidden) check();
    };

    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true
    });
    const heartbeat = setInterval(check, REPLY_HEARTBEAT_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);

    activeWatch = {
      grabNow: () => finish(lastReplyText(target) || bestText)
    };

    check();
  });
}

async function collectReply(targetKey, watchToast) {
  const target = AI_TARGETS[targetKey];

  const reply = await watchForReply(target, () => {
    if (watchToast) watchToast.setMessage("กำลังรับคำตอบ — ปล่อยแท็บนี้ทิ้งไว้ได้เลย");
  });

  if (watchToast) watchToast.remove();

  if (!reply) {
    showToast(
      "รอคำตอบจนหมดเวลาแล้วยังไม่มา — กดลองใหม่เพื่อเฝ้าดูอีกครั้ง",
      () => collectReply(targetKey),
      0,
      "ลองใหม่",
      "alert"
    );
    return;
  }

  await saveAnswers(reply, targetKey);
  showToast("ส่งคำตอบกลับไปหน้า MOOC แล้ว", null, 5000, null, "signal");
}

async function attemptInjection(targetKey, text) {
  const target = AI_TARGETS[targetKey];
  const composer = await waitForComposer(target);

  if (!composer) {
    showToast(
      `เปิดช่องแชทไม่เจอ — ล็อกอิน ${target.label} แล้วกดลองใหม่`,
      () => attemptInjection(targetKey, text),
      0,
      "ลองใหม่",
      "alert"
    );
    return;
  }

  if (!injectText(composer, text)) {
    showToast(
      "วางคำถามลงช่องแชทไม่สำเร็จ — คลิกที่ช่องแชทก่อน แล้วกดลองใหม่",
      () => attemptInjection(targetKey, text),
      0,
      "ลองใหม่",
      "alert"
    );
    return;
  }

  const settings = await loadSettings();
  if (settings.autoFill) {
    // toast ค้างไว้จนกว่าจะได้คำตอบ — ปุ่มในนั้นคือทางลัดถ้า auto ไม่จับให้
    const watchToast = showToast(
      "ใส่คำถามแล้ว — กด Enter เพื่อส่ง แล้วปล่อยทิ้งไว้ได้เลย",
      () => {
        if (activeWatch) activeWatch.grabNow();
      },
      0,
      "ดึงคำตอบตอนนี้",
      "standby",
      true // แถบสแกนใต้ toast บอกว่ายังเฝ้าดูอยู่
    );
    collectReply(targetKey, watchToast);
  } else {
    showToast("ใส่คำถามแล้ว — กด Enter เพื่อส่ง", null, 4000, null, "signal");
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
