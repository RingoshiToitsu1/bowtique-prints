import { packText } from "../lib/pack.js";
import { $, $$, setError } from "./dom.js";

// Wires up the color picker for a pack. `value()` gives the picked colors, or "" and a message if it isn't full.
export function setUpPack(root) {
  const size = Number(root.dataset.pack);
  const status = $("[data-pack-status]", root);
  const error = $("[data-error]", root);
  const rows = $$("[data-pack-color]", root).map((li) => {
    const [less, more] = $$("button", li);
    return { name: li.dataset.packColor, mix: Number(li.dataset.mix), less, more, out: $("output", li), n: 0 };
  });
  const total = () => rows.reduce((t, r) => t + r.n, 0);
  const show = () => {
    const t = total();
    for (const r of rows) {
      r.out.textContent = r.n;
      r.less.setAttribute("aria-disabled", String(r.n === 0));
      r.more.setAttribute("aria-disabled", String(t >= size));
    }
    status.textContent = t === size ? `All ${size} picked` : `${t} of ${size} picked`;
    if (t === size) setError(error, [], "");
  };
  for (const r of rows) {
    r.less.addEventListener("click", () => { if (r.n > 0) { r.n--; show(); } });
    r.more.addEventListener("click", () => { if (total() < size) { r.n++; show(); } });
  }
  $("[data-pack-mix]", root).addEventListener("click", () => { rows.forEach((r) => { r.n = r.mix; }); show(); });
  show();
  return {
    value() {
      const left = size - total();
      if (!left) return packText(rows.map((r) => [r.name, r.n]));
      setError(error, [], left === size ? `Pick your ${size} hearts first.` : `Pick ${left} more first.`);
      (rows.find((r) => r.more.getAttribute("aria-disabled") !== "true") ?? rows[0]).more.focus();
      return "";
    },
  };
}
