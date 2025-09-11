// === ปุ่ม Copy All (อยู่ด้านบนสุดของ body) ===
const copyAllBtn = document.createElement("button");
copyAllBtn.innerText = "📋 Copy All Questions";
copyAllBtn.type = "button"; // ป้องกันการ submit
copyAllBtn.style.position = "fixed";
copyAllBtn.style.top = "10px";
copyAllBtn.style.right = "10px";
copyAllBtn.style.zIndex = "9999";
copyAllBtn.style.padding = "8px 18px"; // smaller
copyAllBtn.style.borderRadius = "120px"; // smaller radius
copyAllBtn.style.background = "rgba(30, 30, 30, 0.95)";
copyAllBtn.style.color = "#fff";
copyAllBtn.style.boxShadow = "0 2px 12px 0 rgba(0,0,0,0.25)";
copyAllBtn.style.border = "1px solid #444";
copyAllBtn.style.textShadow = "0 1px 2px #000a";
copyAllBtn.style.backdropFilter = "blur(0.5px)"; // less blur
copyAllBtn.style.transition = "box-shadow 0.3s, background 0.3s";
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
  copyBtn.type = "button";
  copyBtn.style.marginTop = "8px";
  copyBtn.style.padding = "7px 14px"; // smaller
  copyBtn.style.borderRadius = "120px"; // smaller radius
  copyBtn.style.background = "rgba(40, 40, 40, 0.95)";
  copyBtn.style.color = "#fff";
  copyBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.18)";
  copyBtn.style.border = "1px solid #444";
  copyBtn.style.textShadow = "0 1px 2px #000a";
  copyBtn.style.backdropFilter = "blur(0.3px)"; // less blur
  copyBtn.style.transition = "box-shadow 0.3s, background 0.3s";

  copyBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(textToCopy).then(() => {
      copyBtn.innerText = "✅ คัดลอกแล้ว!";
      setTimeout(() => copyBtn.innerText = "📋 Copy ข้อนี้", 1500);
    });
  });

  q.appendChild(copyBtn);
});
