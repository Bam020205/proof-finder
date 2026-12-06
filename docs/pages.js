const form = document.querySelector("form");
const result = document.querySelector("#results");
const worker = new Worker("./proof-worker.js");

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
const problemBar = document.querySelector("#problems");
const problems = [
  {premises: "¬(P ∨ Q)\n¬P → R", goal: "R", shortest: 3},
  {premises: "A → B\nB → C\n¬C", goal: "¬A", shortest: 2},
  {premises: "(P ∨ Q) ∧ (P ∨ R)\n¬P", goal: "Q ∧ R", shortest: 2},
  {premises: "P ↔ Q\nP → R\n¬R", goal: "¬Q", shortest: 4}
];
const scores = problems.map(() => 0);
const drafts = problems.map(() => "");
const feedback = problems.map(() => null);
let current = 0;
let submitted = 0;
const steps = document.querySelector("#steps");
const problemButtons = [];
function refreshScores() {
  document.querySelector("#score").textContent = "Total: " + scores.reduce((sum, score) => sum + score, 0) + " / 20";
  problemButtons.forEach((button, i) => {
    button.textContent = "Problem " + (i + 1) + " · " + scores[i] + "/5";
    button.setAttribute("aria-pressed", String(i === current));
  });
}
function loadProblem(index) {
  drafts[current] = steps.value;
  current = index;
  const {premises, goal} = problems[index];
  form.elements.premises.value = premises;
  form.elements.goal.value = goal;
  steps.value = drafts[index];
  document.querySelector("#problem-title").textContent = "Problem " + (index + 1);
  if (feedback[index]) render(feedback[index]);
  else {
    result.replaceChildren();
    add(result, "p", "Enter a proof for this problem.");
  }
  refreshScores();
}
if (problemBar) {
  problems.forEach((_, i) => {
    const button = add(problemBar, "button");
    button.type = "button";
    button.addEventListener("click", () => loadProblem(i));
    problemButtons.push(button);
  });
  loadProblem(0);
}
function finish(data, grade = true) {
  buttons.forEach(button => { button.disabled = false; });
  problemButtons.forEach(button => { button.disabled = false; });
  if (problemBar && grade) {
    const length = data.goalLength;
    const points = !Number.isInteger(length) ? 0 : length <= problems[submitted].shortest ? 5 : 4;
    scores[submitted] = points;
    data = {...data, status: data.status + " Score: " + points + " / 5."};
    feedback[submitted] = data;
    refreshScores();
  }
  render(data);
}
worker.onmessage = ({data}) => finish(data);
worker.onerror = () => finish({status: "The proof engine could not load. Refresh the page and try again."}, false);
form.addEventListener("submit", event => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(form));
  payload.mode = problemBar ? "check" : event.submitter?.value ?? "find";
  if (problemBar) {
    submitted = current;
    Object.assign(payload, problems[submitted]);
    problemButtons.forEach(button => { button.disabled = true; });
  }
  buttons.forEach(button => { button.disabled = true; });
  result.replaceChildren();
  add(result, "p", "Checking formulas…");
  worker.postMessage(payload);
});


