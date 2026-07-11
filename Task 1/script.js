// ---------- Elements ----------

const displayEl = document.getElementById("screenDisplay");
const historyEl = document.getElementById("screenHistory");
const keypad = document.querySelector(".keypad");
const tapeList = document.getElementById("tapeList");
const tapeClearBtn = document.getElementById("tapeClear");

// ---------- State ----------

let currentValue = "0";
let firstOperand = null;
let pendingOperator = null;
let waitingForSecondOperand = false;
let expressionLabel = ""; // shown in the small line above the main display

const MAX_DIGITS = 12;

// ---------- Formatting ----------

function formatForDisplay(numString){
  // numString may be a plain number string; trim floating point noise and long results.
  const num = Number(numString);
  if (!isFinite(num)) return "Error";

  let str;
  if (Math.abs(num) >= 1e12 || (Math.abs(num) < 1e-9 && num !== 0)) {
    str = num.toExponential(5);
  } else {
    str = String(Math.round((num + Number.EPSILON) * 1e9) / 1e9);
    if (str.replace(/[-.]/g, "").length > MAX_DIGITS) {
      str = num.toPrecision(MAX_DIGITS - (str.includes("-") ? 1 : 0)).replace(/\.?0+$/, "");
    }
  }
  return str;
}

function updateDisplay(){
  displayEl.textContent = currentValue;
  historyEl.textContent = expressionLabel || "\u00A0";
}

// ---------- Core input handlers ----------

function inputDigit(digit){
  if (waitingForSecondOperand){
    currentValue = digit;
    waitingForSecondOperand = false;
  } else {
    if (currentValue.replace(/[-.]/g, "").length >= MAX_DIGITS) return;
    currentValue = currentValue === "0" ? digit : currentValue + digit;
  }
  updateDisplay();
}

function inputDecimal(){
  if (waitingForSecondOperand){
    currentValue = "0.";
    waitingForSecondOperand = false;
    updateDisplay();
    return;
  }
  if (!currentValue.includes(".")) {
    currentValue += ".";
    updateDisplay();
  }
}

function toggleSign(){
  if (currentValue === "0") return;
  currentValue = currentValue.startsWith("-") ? currentValue.slice(1) : "-" + currentValue;
  updateDisplay();
}

function inputPercent(){
  const num = Number(currentValue);
  currentValue = formatForDisplay(String(num / 100));
  updateDisplay();
}

function resetAll(){
  currentValue = "0";
  firstOperand = null;
  pendingOperator = null;
  waitingForSecondOperand = false;
  expressionLabel = "";
  clearActiveOperatorHighlight();
  updateDisplay();
}

const OPS = {
  "+": (a, b) => a + b,
  "−": (a, b) => a - b,
  "×": (a, b) => a * b,
  "÷": (a, b) => (b === 0 ? NaN : a / b),
};

function clearActiveOperatorHighlight(){
  keypad.querySelectorAll(".key--op.is-active").forEach(k => k.classList.remove("is-active"));
}

function handleOperator(nextOperator, opButtonEl){
  const inputValue = Number(currentValue);

  if (pendingOperator && waitingForSecondOperand){
    // Operator tapped twice in a row: just swap which operator is pending.
    pendingOperator = nextOperator;
    expressionLabel = `${formatForDisplay(String(firstOperand))} ${nextOperator}`;
    clearActiveOperatorHighlight();
    if (opButtonEl) opButtonEl.classList.add("is-active");
    updateDisplay();
    return;
  }

  if (firstOperand === null){
    firstOperand = inputValue;
  } else if (pendingOperator){
    const result = OPS[pendingOperator](firstOperand, inputValue);
    if (Number.isNaN(result)){
      showError();
      return;
    }
    currentValue = formatForDisplay(String(result));
    firstOperand = Number(currentValue);
    updateDisplay();
  }

  pendingOperator = nextOperator;
  waitingForSecondOperand = true;
  expressionLabel = `${formatForDisplay(String(firstOperand))} ${nextOperator}`;
  clearActiveOperatorHighlight();
  if (opButtonEl) opButtonEl.classList.add("is-active");
  updateDisplay();
}

function performEquals(){
  if (pendingOperator === null || waitingForSecondOperand) return;

  const secondOperand = Number(currentValue);
  const result = OPS[pendingOperator](firstOperand, secondOperand);

  const exprText = `${formatForDisplay(String(firstOperand))} ${pendingOperator} ${formatForDisplay(String(secondOperand))}`;

  if (Number.isNaN(result)){
    showError();
    addTapeEntry(exprText, "Error");
    return;
  }

  const resultText = formatForDisplay(String(result));
  addTapeEntry(exprText, resultText);

  currentValue = resultText;
  expressionLabel = `${exprText} =`;
  firstOperand = null;
  pendingOperator = null;
  waitingForSecondOperand = true; // next digit starts a fresh number
  clearActiveOperatorHighlight();
  updateDisplay();
}

function showError(){
  currentValue = "Error";
  expressionLabel = "";
  firstOperand = null;
  pendingOperator = null;
  waitingForSecondOperand = true;
  clearActiveOperatorHighlight();
  updateDisplay();
}

// ---------- Tape history ----------

function addTapeEntry(expr, result){
  const li = document.createElement("li");
  li.className = "tape__entry";
  li.innerHTML = `
    <span class="tape__entry-expr">${expr} =</span>
    <span class="tape__entry-result">${result}</span>
  `;
  li.addEventListener("click", () => {
    if (result === "Error") return;
    currentValue = result;
    expressionLabel = "";
    firstOperand = null;
    pendingOperator = null;
    waitingForSecondOperand = true;
    clearActiveOperatorHighlight();
    updateDisplay();
  });
  tapeList.appendChild(li);
  tapeList.scrollTop = 0;
}

tapeClearBtn.addEventListener("click", () => {
  tapeList.innerHTML = "";
});

// ---------- Keypad click handling ----------

keypad.addEventListener("click", (e) => {
  const btn = e.target.closest(".key");
  if (!btn) return;

  if (btn.dataset.digit !== undefined){
    inputDigit(btn.dataset.digit);
    return;
  }

  switch (btn.dataset.action){
    case "clear": resetAll(); break;
    case "sign": toggleSign(); break;
    case "percent": inputPercent(); break;
    case "decimal": inputDecimal(); break;
    case "operator": handleOperator(btn.dataset.op, btn); break;
    case "equals": performEquals(); break;
  }
});

// Brief visual "press" feedback also for keyboard-triggered input.
function flashKey(selector){
  const btn = keypad.querySelector(selector);
  if (!btn) return;
  btn.classList.add("is-pressed");
  setTimeout(() => btn.classList.remove("is-pressed"), 100);
}

// ---------- Keyboard support ----------

document.addEventListener("keydown", (e) => {
  const { key } = e;

  if (/^[0-9]$/.test(key)){
    inputDigit(key);
    flashKey(`[data-digit="${key}"]`);
    return;
  }

  if (key === "."){
    inputDecimal();
    flashKey('[data-action="decimal"]');
    return;
  }

  const opMap = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  if (opMap[key]){
    const opChar = opMap[key];
    const btn = keypad.querySelector(`[data-op="${opChar}"]`);
    handleOperator(opChar, btn);
    if (btn) flashKey(`[data-op="${opChar}"]`);
    e.preventDefault();
    return;
  }

  if (key === "Enter" || key === "="){
    performEquals();
    flashKey('[data-action="equals"]');
    e.preventDefault();
    return;
  }

  if (key === "Escape"){
    resetAll();
    flashKey('[data-action="clear"]');
    return;
  }

  if (key === "Backspace"){
    if (currentValue.length > 1 && currentValue !== "0" && !waitingForSecondOperand){
      currentValue = currentValue.slice(0, -1);
      if (currentValue === "" || currentValue === "-") currentValue = "0";
    } else {
      currentValue = "0";
    }
    updateDisplay();
    return;
  }

  if (key === "%"){
    inputPercent();
    flashKey('[data-action="percent"]');
  }
});

// ---------- Init ----------

updateDisplay();