const form = document.querySelector("form");
const result = document.querySelector("#results");
const worker = new Worker("./proof-worker.js");

const problems = [
  {id: 1, label: "Problem 1", points: 5, focus: "Rules 1–8", premises: "¬(P ∨ Q)\n¬P → R", goal: "R"},
  {id: 2, label: "Problem 2", points: 5, focus: "Rules 1–8", premises: "A → B\nB → C\n¬C", goal: "¬A"},
  {id: 3, label: "Problem 3", points: 5, focus: "Rules 9–18", premises: "(P ∨ Q) ∧ (P ∨ R)\n¬P", goal: "Q ∧ R"},
  {id: 4, label: "Problem 4", points: 5, focus: "Rules 9–18", premises: "P ↔ Q\nP → R\n¬R", goal: "¬Q"}
];
const solved = new Set();
let current = problems[0];

const problemBar = document.querySelector("#problems");
const scoreEl = document.querySelector("#score");
const premisesField = document.querySelector("#premises");
const goalField = document.querySelector("#goal");
const stepsField = document.querySelector("#steps");

function updateScore() {
  const total = problems.filter(p => solved.has(p.id)).reduce((sum, p) => sum + p.points, 0);
  scoreEl.textContent = total;
}
function refreshProblemButtons() {
  [...problemBar.children].forEach((btn, idx) => {
    const p = problems[idx];
    btn.textContent = p.label + (solved.has(p.id) ? " ✓" : "");
    btn.setAttribute("aria-pressed", String(p.id === current.id));
  });
}
function loadProblem(problem) {
  current = problem;
  premisesField.value = problem.premises;
  goalField.value = problem.goal;
  refreshProblemButtons();
}
for (const problem of problems) {
  const btn = add(problemBar, "button", problem.label);
  btn.type = "button";
  btn.title = problem.focus + " · " + problem.points + " pts";
  btn.addEventListener("click", () => {
    stepsField.value = "";
    loadProblem(problem);
  });
}
loadProblem(current);
updateScore();

function add(parent, tag, text, css) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (css) item.className = css;
  parent.append(item);
  return item;
}
function render({status, rows, derived}) {
  result.replaceChildren();
  add(result, "p", status, rows ? "success" : "warning");
  if (!rows) return;
  add(result, "p", "Derived lines: " + derived);
  const table = add(result, "table");
  const headers = add(add(table, "thead"), "tr");
  for (const title of ["Line", "Statement", "Justification"]) add(headers, "th", title).scope = "col";
  const body = add(table, "tbody");
  rows.forEach((entry, i) => {
    const row = add(body, "tr", undefined, entry.goal ? "goal" : "");
    for (const value of [i + 1, entry.formula, entry.note]) add(row, "td", value);
  });
}
const buttons = [...form.querySelectorAll("button")];
function finish(data) {
  buttons.forEach(button => { button.disabled = false; });
  if (data.solved && premisesField.value.trim() === current.premises.trim() && goalField.value.trim() === current.goal.trim()) {
    solved.add(current.id);
    updateScore();
    refreshProblemButtons();
  }
  render(data);
}
worker.onmessage = ({data}) => finish(data);
worker.onerror = () => finish({status: "The proof engine could not load. Refresh the page and try again."});
form.addEventListener("submit", event => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(form));
  payload.mode = event.submitter?.value ?? "find";
  buttons.forEach(button => { button.disabled = true; });
  result.replaceChildren();
  add(result, "p", "Checking formulas…");
  worker.postMessage(payload);
});