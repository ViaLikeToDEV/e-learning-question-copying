// === Container for top controls ===
const controlsContainer = document.createElement("div");
controlsContainer.style.position = "fixed";
controlsContainer.style.top = "8px";
controlsContainer.style.right = "8px";
controlsContainer.style.zIndex = "9999";
controlsContainer.style.display = "flex";
controlsContainer.style.gap = "12px";
controlsContainer.style.alignItems = "center";
controlsContainer.style.padding = "10px 16px";
controlsContainer.style.background = "rgba(30, 30, 30, 0.98)";
controlsContainer.style.border = "1px solid #555";
controlsContainer.style.borderRadius = "12px";
controlsContainer.style.boxShadow = "0 2px 12px 0 rgba(0,0,0,0.35)";
controlsContainer.style.backdropFilter = "blur(8px)";
controlsContainer.style.cursor = "grab";
controlsContainer.style.userSelect = "none";
controlsContainer.style.touchAction = "none";
document.body.appendChild(controlsContainer);

// === Draggable functionality ===
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

controlsContainer.addEventListener("mousedown", (e) => {
  // Only drag if clicking on the container itself, not on buttons/inputs
  if (e.target === controlsContainer || e.target.parentElement === controlsContainer) {
    isDragging = true;
    dragOffsetX = e.clientX - controlsContainer.getBoundingClientRect().left;
    dragOffsetY = e.clientY - controlsContainer.getBoundingClientRect().top;
    controlsContainer.style.cursor = "grabbing";
    controlsContainer.style.pointerEvents = "none";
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
    controlsContainer.style.pointerEvents = "auto";
  }
}, { passive: true });

// === Global toggle for including choices ===
const toggleContainer = document.createElement("div");
toggleContainer.style.display = "flex";
toggleContainer.style.alignItems = "center";
toggleContainer.style.gap = "8px";
toggleContainer.style.padding = "4px 8px";
toggleContainer.style.background = "rgba(60, 60, 60, 0.8)";
toggleContainer.style.borderRadius = "6px";
toggleContainer.style.border = "1px solid #666";

const globalToggle = document.createElement("input");
globalToggle.type = "checkbox";
globalToggle.checked = true;
globalToggle.style.cursor = "pointer";
globalToggle.style.width = "18px";
globalToggle.style.height = "18px";
globalToggle.style.accentColor = "#4CAF50";

const toggleText = document.createElement("label");
toggleText.innerText = "Include Choices";
toggleText.style.cursor = "pointer";
toggleText.style.fontSize = "12px";
toggleText.style.color = "#e0e0e0";
toggleText.style.fontWeight = "500";
toggleText.style.userSelect = "none";
toggleText.style.margin = "0";

toggleText.addEventListener("click", () => {
  globalToggle.click();
});

toggleContainer.appendChild(globalToggle);
toggleContainer.appendChild(toggleText);
controlsContainer.appendChild(toggleContainer);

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

controlsContainer.appendChild(copyAllBtn);

copyAllBtn.addEventListener("click", () => {
  let allText = "";

  // Target legend elements with Thai question text
  const legends = document.querySelectorAll("legend.response-fieldset-legend");
  legends.forEach((legend, idx) => {
    let text = `คำถาม ${idx + 1}: ` + legend.innerText.trim();
    
    // Add choices if toggle is checked
    if (globalToggle.checked) {
      const fieldset = legend.closest("fieldset");
      if (fieldset) {
        const labels = fieldset.querySelectorAll(".response-label.field-label");
        if (labels.length > 0) {
          text += "\n\nตัวเลือก:\n";
          labels.forEach((label, i) => {
            const labelText = label.innerText.trim();
            if (labelText) {
              text += `${i + 1}. ${labelText}\n`;
            }
          });
        }
      }
    }
    
    allText += text + "\n\n";
  });

  // Also include traditional formulation questions
  const questions = document.querySelectorAll(".formulation.clearfix");
  questions.forEach((q, idx) => {
    const qtextDiv = q.querySelector(".qtext");
    const answerDiv = q.querySelector(".answer");

    let text = `คำถาม ${legends.length + idx + 1}: ` + (qtextDiv ? qtextDiv.innerText.trim() : "");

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

// === ปุ่ม Copy แยกแต่ละข้อ (Legend elements) ===
const legends = document.querySelectorAll("legend.response-fieldset-legend");

legends.forEach((legend, idx) => {
  const fieldset = legend.closest("fieldset");
  const legendText = legend.innerText.trim();
  
  // Get all choices from the fieldset
  const choices = [];
  if (fieldset) {
    const labels = fieldset.querySelectorAll(".response-label.field-label");
    labels.forEach(label => {
      const text = label.innerText.trim();
      if (text) choices.push(text);
    });
  }

  // Create container for button
  const container = document.createElement("div");
  container.style.marginTop = "8px";
  container.style.marginLeft = "10px";

  // Create copy button
  const copyBtn = document.createElement("button");
  copyBtn.innerText = "📋 Copy with choice";
  copyBtn.type = "button";
  copyBtn.style.padding = "7px 14px";
  copyBtn.style.borderRadius = "120px";
  copyBtn.style.background = "rgba(40, 40, 40, 0.95)";
  copyBtn.style.color = "#fff";
  copyBtn.style.boxShadow = "0 2px 8px 0 rgba(0,0,0,0.18)";
  copyBtn.style.border = "1px solid #444";
  copyBtn.style.textShadow = "0 1px 2px #000a";
  copyBtn.style.backdropFilter = "blur(0.3px)";
  copyBtn.style.transition = "box-shadow 0.3s, background 0.3s";
  copyBtn.style.cursor = "pointer";

  copyBtn.addEventListener("click", () => {
    let textToCopy = legendText;
    
    if (globalToggle.checked && choices.length > 0) {
      textToCopy += "\n\nตัวเลือก:\n";
      choices.forEach((choice, i) => {
        textToCopy += `${i + 1}. ${choice}\n`;
      });
    }

    navigator.clipboard.writeText(textToCopy).then(() => {
      copyBtn.innerText = "✅ คัดลอกแล้ว!";
      setTimeout(() => copyBtn.innerText = "📋 Copy with choice", 1500);
    });
  });

  container.appendChild(copyBtn);
  legend.parentElement.insertBefore(container, legend.nextSibling);
});

// === ปุ่ม Copy แยกแต่ละข้อ (Formulation elements) ===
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
