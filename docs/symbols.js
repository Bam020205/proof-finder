const fields = document.querySelectorAll("#premises:not([readonly]), #goal:not([readonly]), #steps");
let active = fields[0];

for (const field of fields) {
  field.addEventListener("focus", () => { active = field; });
}

for (const button of document.querySelectorAll("[data-symbol]")) {
  button.addEventListener("mousedown", event => event.preventDefault());
  button.addEventListener("click", () => {
    const start = active.selectionStart;
    const end = active.selectionEnd;
    if (active.maxLength >= 0 && active.value.length - (end - start) + 1 > active.maxLength) return;
    active.setRangeText(button.dataset.symbol, start, end, "end");
    active.focus();
  });
}

if (document.querySelector("#manual") && document.querySelector("#steps").value.trim()) document.querySelector("#manual").open = true;


