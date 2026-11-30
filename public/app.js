const OP_SYMBOLS = {
  add: "+",
  subtract: "−",
  multiply: "×",
  divide: "÷",
  power: "^",
};

const LOCAL_FALLBACK_OPS = {
  add: (a, b) => Number(a) + Number(b),
  subtract: (a, b) => Number(a) - Number(b),
  multiply: (a, b) => Number(a) * Number(b),
  divide: (a, b) => {
    if (Number(b) === 0) {
      throw new Error("Division by zero is undefined.");
    }
    return Number(a) / Number(b);
  },
  power: (a, b) => Math.pow(Number(a), Number(b)),
};

const state = {
  currentInput: "0",
  firstOperand: null,
  operation: null,
  awaitingSecondOperand: false,
  justEvaluated: false,
  busy: false,
  history: [],
};

const expressionEl = document.getElementById("expression-display");
const valueEl = document.getElementById("value-display");
const errorEl = document.getElementById("error-display");
const modePillEl = document.getElementById("mode-pill");
const historyListEl = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history");
const opButtons = Array.from(document.querySelectorAll("[data-op]"));

if (window.location.protocol === "file:") {
  modePillEl.textContent = "Local Fallback";
}

function formatNumber(num) {
  if (Object.is(num, -0)) return "0";
  const rounded = Number(num.toPrecision(12));
  return String(rounded);
}

function clearError() {
  errorEl.textContent = "";
}

function setError(message) {
  errorEl.textContent = message;
}

function render() {
  valueEl.textContent = state.currentInput;

  if (state.firstOperand !== null && state.operation) {
    const symbol = OP_SYMBOLS[state.operation];
    expressionEl.textContent = `${state.firstOperand} ${symbol}`;
  } else if (!state.justEvaluated) {
    expressionEl.textContent = "";
  }

  opButtons.forEach((btn) => {
    const active = btn.dataset.op === state.operation && state.awaitingSecondOperand;
    btn.classList.toggle("is-active", active);
  });
}

function renderHistory() {
  historyListEl.innerHTML = "";
  if (state.history.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "history-empty";
    emptyItem.textContent = "No calculations yet.";
    historyListEl.appendChild(emptyItem);
    return;
  }

  state.history.forEach((entry) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item-btn";
    btn.title = "Click to load result";

    const exprSpan = document.createElement("span");
    exprSpan.className = "history-expr";
    exprSpan.textContent = entry.expression;

    const resSpan = document.createElement("span");
    resSpan.className = "history-res";
    resSpan.textContent = `= ${entry.result}`;

    btn.appendChild(exprSpan);
    btn.appendChild(resSpan);
    btn.addEventListener("click", () => {
      clearError();
      state.currentInput = entry.result;
      state.justEvaluated = true;
      state.awaitingSecondOperand = false;
      expressionEl.textContent = entry.expression;
      render();
    });

    li.appendChild(btn);
    historyListEl.appendChild(li);
  });
}

async function computeRemote(operation, a, b) {
  if (window.location.protocol === "file:") {
    return LOCAL_FALLBACK_OPS[operation](a, b);
  }

  const response = await fetch("/api/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation, a, b }),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Calculation failed.");
  }
  return payload.result;
}

function inputDigit(digit) {
  clearError();
  if (state.awaitingSecondOperand || state.justEvaluated) {
    state.currentInput = digit;
    state.awaitingSecondOperand = false;
    state.justEvaluated = false;
  } else {
    state.currentInput = state.currentInput === "0" ? digit : state.currentInput + digit;
  }
  render();
}

function inputDecimal() {
  clearError();
  if (state.awaitingSecondOperand || state.justEvaluated) {
    state.currentInput = "0.";
    state.awaitingSecondOperand = false;
    state.justEvaluated = false;
    render();
    return;
  }
  if (!state.currentInput.includes(".")) {
    state.currentInput += ".";
    render();
  }
}

function toggleSign() {
  clearError();
  if (state.currentInput === "0") return;
  state.currentInput = state.currentInput.startsWith("-")
    ? state.currentInput.slice(1)
    : "-" + state.currentInput;
  render();
}

function backspace() {
  clearError();
  if (state.awaitingSecondOperand || state.justEvaluated) {
    return;
  }
  if (state.currentInput.length <= 1 || (state.currentInput.length === 2 && state.currentInput.startsWith("-"))) {
    state.currentInput = "0";
  } else {
    state.currentInput = state.currentInput.slice(0, -1);
  }
  render();
}

function resetAll() {
  state.currentInput = "0";
  state.firstOperand = null;
  state.operation = null;
  state.awaitingSecondOperand = false;
  state.justEvaluated = false;
  expressionEl.textContent = "";
  clearError();
  render();
}

async function evaluateCurrent() {
  if (state.operation === null || state.firstOperand === null || state.busy) {
    return false;
  }

  const a = Number(state.firstOperand);
  const b = Number(state.currentInput);
  const symbol = OP_SYMBOLS[state.operation];
  const expression = `${state.firstOperand} ${symbol} ${state.currentInput}`;

  state.busy = true;
  clearError();

  try {
    const rawResult = await computeRemote(state.operation, a, b);
    const formatted = formatNumber(rawResult);
    state.currentInput = formatted;
    state.firstOperand = null;
    state.operation = null;
    state.awaitingSecondOperand = false;
    state.justEvaluated = true;
    expressionEl.textContent = `${expression} =`;
    state.history.unshift({ expression, result: formatted });
    if (state.history.length > 25) {
      state.history.pop();
    }
    render();
    renderHistory();
    return true;
  } catch (err) {
    setError(err.message);
    return false;
  } finally {
    state.busy = false;
  }
}

async function chooseOperation(nextOp) {
  clearError();
  if (state.busy) return;

  if (state.operation && !state.awaitingSecondOperand) {
    const ok = await evaluateCurrent();
    if (!ok) return;
  }

  state.firstOperand = state.currentInput;
  state.operation = nextOp;
  state.awaitingSecondOperand = true;
  state.justEvaluated = false;
  render();
}

document.querySelector(".keypad").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.digit !== undefined) {
    inputDigit(button.dataset.digit);
  } else if (button.dataset.op) {
    chooseOperation(button.dataset.op);
  } else if (button.dataset.action === "decimal") {
    inputDecimal();
  } else if (button.dataset.action === "sign") {
    toggleSign();
  } else if (button.dataset.action === "backspace") {
    backspace();
  } else if (button.dataset.action === "clear") {
    resetAll();
  } else if (button.dataset.action === "equals") {
    evaluateCurrent();
  }
});

clearHistoryBtn.addEventListener("click", () => {
  state.history = [];
  renderHistory();
});

document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const { key } = event;
  if (/^[0-9]$/.test(key)) {
    inputDigit(key);
  } else if (key === ".") {
    inputDecimal();
  } else if (key === "+") {
    chooseOperation("add");
  } else if (key === "-") {
    chooseOperation("subtract");
  } else if (key === "*") {
    chooseOperation("multiply");
  } else if (key === "/") {
    event.preventDefault();
    chooseOperation("divide");
  } else if (key === "^") {
    chooseOperation("power");
  } else if (key === "Enter" || key === "=") {
    event.preventDefault();
    evaluateCurrent();
  } else if (key === "Backspace") {
    backspace();
  } else if (key === "Escape") {
    resetAll();
  }
});

render();
renderHistory();
