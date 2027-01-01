import { to } from "../lib/links.js";
import { add, isSaved, MAX } from "../lib/bag.js";
import { $, $$, el, icon, say, setError } from "./dom.js";
import { PACK } from "../lib/pack.js";
import { setUpPack } from "./pack.js";
import { setUpStepper } from "./stepper.js";

// Photos
const slides = $$("[data-slide]");
const thumbs = $$("[data-thumb]");
thumbs.forEach((thumb, i) =>
  thumb.addEventListener("click", () => {
    slides.forEach((s, n) => s.classList.toggle("is-current", n === i));
    thumbs.forEach((t, n) => t.setAttribute("aria-pressed", String(n === i)));
  }),
);

// Add to bag
const form = $("[data-add-form]");
if (form) {
  const stepper = setUpStepper($("[data-stepper]", form));
  const status = $("[data-status]", form);
  const packBox = $("[data-pack]", form);
  const pack = packBox && setUpPack(packBox);
  const groups = $$("[data-option]", form).map((group) => ({
    name: group.dataset.option,
    radios: $$("input", group),
    error: $("[data-error]", group),
  }));
  groups.forEach((g) => g.radios.forEach((r) => r.addEventListener("change", () => setError(g.error, g.radios, ""))));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const options = {};
    let first = null;
    for (const g of groups) {
      const chosen = g.radios.find((r) => r.checked);
      setError(g.error, g.radios, chosen ? "" : `Pick ${/^[aeiou]/i.test(g.name) ? "an" : "a"} ${g.name.toLowerCase()} first.`);
      if (chosen) options[g.name] = chosen.value;
      else first ??= g.radios[0];
    }
    if (first) { status.replaceChildren(); first.focus(); return; }
    if (pack) {
      const picked = pack.value();
      if (!picked) { status.replaceChildren(); return; }
      options[PACK] = picked;
    }

    const capped = add(form.dataset.slug, options, stepper.value());
    stepper.reset();
    const words = capped ? `That's the most I can add: ${MAX} of one item.` : "Added to your bag.";
    say(status, icon("check"), el("span", {}, words, " ",
      isSaved()
        ? el("a", { href: to("/bag/") }, "See your bag")
        : "Your browser is blocking storage, so your bag won't be saved between pages."));
  });
}

// Share this print: the phone's own share sheet, or a copied link on a computer.
const share = $("[data-share]");
if (share) share.addEventListener("click", async () => {
  const url = share.dataset.share;
  const box = $("[data-share-status]");
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: share.dataset.shareTitle, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url); say(box, `Link copied: ${url}`); } catch { say(box, `Here's the link: ${url}`); }
});
