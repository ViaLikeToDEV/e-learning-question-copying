// === ปุ่ม Copy All (อยู่ด้านบนสุดของ body) ===
const copyAllBtn = document.createElement("button");
copyAllBtn.innerText = "📋 Copy All Questions";
copyAllBtn.type = "button"; // ป้องกันการ submit
copyAllBtn.style.position = "fixed";
copyAllBtn.style.top = "10px";
copyAllBtn.style.right = "10px";
copyAllBtn.style.zIndex = "9999";
copyAllBtn.style.padding = "8px 14px";
copyAllBtn.style.background = "#ff9800";
copyAllBtn.style.color = "white";
copyAllBtn.style.border = "none";
copyAllBtn.style.borderRadius = "6px";
copyAllBtn.style.cursor = "pointer";
document.body.appendChild(copyAllBtn);

copyAllBtn.addEventListener("click", () => {
  let allText = "";

  const questions = document.querySelectorAll(".formulation.clearfix");
  questions.forEach((q, idx) => {
    const qtextDiv = q.querySelector(".qtext");
    const answerDiv = q.querySelector(".answer");

    let text = `คำถาม ${idx + 1}: ` + (qtextDiv ? qtextDiv.innerText.trim() : "");

    if (answerDiv) {
      const answers = answerDiv.querySelectorAll(".d-flex.w-auto");
      answers.forEach(ans => {
        text += "\n" + ans.innerText.trim();
      });
    }

    allText += text + "\n\n";
  });

  navigator.clipboard.writeText(allText).then(() => {
    copyAllBtn.innerText = "✅ คัดลอกทั้งหมดแล้ว!";
    setTimeout(() => copyAllBtn.innerText = "📋 Copy All Questions", 2000);
  });
});

// === ปุ่ม Copy แยกแต่ละข้อ ===
const questions = document.querySelectorAll(".formulation.clearfix");

questions.forEach((q, idx) => {
  const qtextDiv = q.querySelector(".qtext");
  const answerDiv = q.querySelector(".answer");

  if (!qtextDiv) return;

  let textToCopy = `คำถาม ${idx + 1}: ` + qtextDiv.innerText.trim();

  if (answerDiv) {
    const answers = answerDiv.querySelectorAll(".d-flex.w-auto");
    answers.forEach(ans => {
      textToCopy += "\n" + ans.innerText.trim();
    });
  }

  const copyBtn = document.createElement("button");
  copyBtn.innerText = "📋 Copy ข้อนี้";
  copyBtn.type = "button"; // ป้องกันการ submit
  copyBtn.style.marginTop = "10px";
  copyBtn.style.padding = "6px 12px";
  copyBtn.style.borderRadius = "5px";
  copyBtn.style.cursor = "pointer";
  copyBtn.style.background = "#28a745";
  copyBtn.style.color = "white";
  copyBtn.style.border = "none";

  copyBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(textToCopy).then(() => {
      copyBtn.innerText = "✅ คัดลอกแล้ว!";
      setTimeout(() => copyBtn.innerText = "📋 Copy ข้อนี้", 1500);
    });
  });

  q.appendChild(copyBtn);
});
