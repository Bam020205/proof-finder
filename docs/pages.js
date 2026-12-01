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
function finish(data) {
  buttons.forEach(button => { button.disabled = false; });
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

