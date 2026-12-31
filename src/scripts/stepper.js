import { MAX } from "../lib/bag.js";

// Wires up a − [n] + control. Calls `change` with the new number.
export function setUpStepper(root, change = () => {}) {
  const input = root.querySelector("input");
  const [less, more] = root.querySelectorAll("button");
  const show = (n) => {
    input.value = n;
    // aria-disabled, not disabled, so the keyboard doesn't lose its place at 1 or 20.
    less.setAttribute("aria-disabled", String(n <= 1));
    more.setAttribute("aria-disabled", String(n >= MAX));
  };
  const current = () => Math.min(MAX, Math.max(1, Math.round(Number(input.value)) || 1));
  const set = (n) => {
    const next = Math.min(MAX, Math.max(1, n));
    show(next);
    change(next);
  };
  less.addEventListener("click", () => current() > 1 && set(current() - 1));
  more.addEventListener("click", () => current() < MAX && set(current() + 1));
  input.addEventListener("change", () => set(current()));
  show(current());
  return { value: current, reset: () => show(1) };
}
