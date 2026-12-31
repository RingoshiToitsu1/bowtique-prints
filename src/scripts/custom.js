import { startCheckout } from "../lib/checkout/index.js";
import { $, $$, readJson, setError } from "./dom.js";
import { openMessagePanel } from "./message-panel.js";

const { site } = readJson("custom-data");
const form = $("[data-custom-form]");
const button = $("button[type=submit]", form);

const fields = $$("[data-field]", form).map((box) => ({
  label: box.dataset.field,
  need: box.dataset.need,
  inputs: $$("input, textarea", box),
  error: $("[data-error]", box),
}));
const valueOf = (f) => (f.inputs[0].type === "checkbox"
  ? f.inputs.filter((i) => i.checked).map((i) => i.value).join(", ")
  : f.inputs[0].type === "radio" ? f.inputs.find((i) => i.checked)?.value ?? "" : f.inputs[0].value.trim());
const check = (f) => {
  const message = f.need && !valueOf(f) ? f.need : "";
  if (f.error) setError(f.error, f.inputs, message);
  return !message;
};
// Once an error is showing, clear it as soon as it's fixed.
fields.forEach((f) => f.inputs.forEach((i) => i.addEventListener("input", () => { if (f.error && !f.error.hidden) check(f); })));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const wrong = fields.filter((f) => !check(f));
  if (wrong.length) { wrong[0].inputs[0].focus(); return; }
  button.setAttribute("aria-busy", "true");
  try {
    const answers = fields.map((f) => ({ label: f.label, value: valueOf(f) }));
    const result = await startCheckout({ kind: "custom", lines: [], fields: answers, subtotalCents: null }, site);
    openMessagePanel({ text: result.text, subject: "Custom print for Bowtique Prints" });
  } finally {
    button.removeAttribute("aria-busy");
  }
});
