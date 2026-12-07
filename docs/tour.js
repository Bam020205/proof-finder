const tour = document.querySelector("#site-tour");
const message = document.querySelector("#tour-message");
const launch = document.querySelector("#start-tour");
const close = document.querySelector("#close-tour");
const proof = document.querySelector('.site-nav a[href="./index.html"]');
const quiz = document.querySelector('.site-nav a[href="./quiz.html"]');
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const steps = [
  {text: "Welcome to Windows 98 Proof Finder!"},
  {target: proof, text: proof.hasAttribute("aria-current") ? "You are currently here." : "This is the Proof Finder."},
  {target: proof, text: "You get answers here."},
  {target: quiz, text: "Here you can assess your skills."},
  {text: "Enjoy!"}
];
let index = 0;
let timer;

function position(animate = false) {
  if (tour.hidden) return;
  const bounds = steps[index].target?.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const x = bounds ? bounds.left + bounds.width / 2 - 21 : (width - tour.offsetWidth) / 2;
  const y = bounds ? bounds.bottom - 4 : (height - tour.offsetHeight) / 2;
  tour.classList.toggle("tour-moving", animate && !reduced.matches);
  tour.style.left = Math.max(8, Math.min(x, width - tour.offsetWidth - 8)) + "px";
  tour.style.top = Math.max(8, Math.min(y, height - tour.offsetHeight - 8)) + "px";
}

function showStep(animate) {
  message.textContent = steps[index].text;
  position(animate);
  if (index < steps.length - 1) {
    timer = setTimeout(() => {
      index++;
      showStep(true);
    }, 2750);
  } else {
    timer = setTimeout(stopTour, 3500);
  }
}

function stopTour() {
  clearTimeout(timer);
  const restoreFocus = document.activeElement === close;
  tour.hidden = true;
  if (restoreFocus) launch.focus();
}

function startTour() {
  clearTimeout(timer);
  index = 0;
  tour.hidden = false;
  showStep(false);
}

launch.addEventListener("click", startTour);
close.addEventListener("click", stopTour);
window.addEventListener("scroll", () => position(), {passive: true});
window.addEventListener("resize", () => position());
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !tour.hidden) stopTour();
});
try {
  if (!sessionStorage.getItem("proof-finder-tour")) {
    sessionStorage.setItem("proof-finder-tour", "seen");
    startTour();
  }
} catch {
  startTour();
}
