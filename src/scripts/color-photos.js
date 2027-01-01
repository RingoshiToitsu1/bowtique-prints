// Tapping a color swaps the product photo to that color. A color's photo is only downloaded when someone picks it.
import { AS_SHOWN, photoFile } from "../lib/photos.js";
import { $, $$ } from "./dom.js";
import { onExtra, showSlide } from "./gallery.js";

const data = document.getElementById("picker-data");
const picker = $("[data-colors]");

if (data && picker) {
  const { base, name, colors, views } = JSON.parse(data.textContent);
  const boxes = $$("[data-color-photo]");
  const slides = $$("[data-view-slide]");
  const buttons = $$("[data-view]");
  const peek = $("[data-peek]");
  const NOTE = "Simulated color. Actual color may vary slightly.";
  const NO_PHOTO = "No picture in this color yet. This is the real photo.";
  let color = AS_SHOWN;
  let view = 0;

  // What to show for the chosen color: which file, and which note (if any) belongs on it.
  function plan(v) {
    if (color === AS_SHOWN || v.sameInEveryColor) return { file: photoFile(v.photo, AS_SHOWN), note: "" };
    if (!colors.includes(color)) return { file: photoFile(v.photo, AS_SHOWN), note: NO_PHOTO };
    return { file: photoFile(v.photo, color), note: v.realColor === color ? "" : NOTE };
  }
  const describe = (v) => {
    const what = v.label ? `${name}, ${v.label.toLowerCase()}` : name;
    return color === AS_SHOWN || v.sameInEveryColor || !colors.includes(color) ? what : `${color} ${what.charAt(0).toLowerCase()}${what.slice(1)}`;
  };

  async function show() {
    const v = views[view];
    const box = boxes[view];
    const { file, note } = plan(v);
    const noteBox = $("[data-color-note]", box);
    const settle = (img) => {
      noteBox.textContent = note || NOTE;
      noteBox.hidden = !note;
      $("img", peek).src = img.src;
      $("[data-peek-name]", peek).textContent = color;
      $("[data-peek-note]", peek).textContent = note;
    };
    const current = $("img:last-of-type", box);
    box.dataset.want = file;
    if ((box.dataset.file ?? photoFile(v.photo, AS_SHOWN)) === file) { current.alt = describe(v); settle(current); return; }

    const next = new Image(1000, 1000);
    next.className = "photo photo-next";
    next.alt = describe(v);
    box.classList.add("is-loading");
    next.src = base + file;
    try { await next.decode(); } catch {
      if (box.dataset.want !== file) return;
      box.classList.remove("is-loading");
      noteBox.textContent = "That picture didn't load. Your color is still picked.";
      noteBox.hidden = false;
      return;
    }
    if (box.dataset.want !== file) return; // another color was tapped while this one loaded
    box.classList.remove("is-loading");
    box.dataset.file = file;
    const old = $$("img", box);
    old.at(-1).after(next);
    old.forEach((o) => o.setAttribute("alt", ""));
    settle(next);
    void next.offsetWidth;
    next.classList.add("is-in");
    setTimeout(() => old.forEach((o) => o.remove()), 320);
  }

  function setView(n) {
    view = n;
    showSlide(slides[n]);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
    show();
  }
  buttons.forEach((b, i) => b.addEventListener("click", () => setView(i)));
  onExtra(() => buttons.forEach((b) => b.setAttribute("aria-pressed", "false")));

  picker.addEventListener("change", (e) => {
    color = e.target.value;
    // A photo that never changes color wouldn't show the pick, so go back to the first one.
    // The same goes for the extra photos and videos.
    setView(views[view].sameInEveryColor ? 0 : view);
  });

  // On phones the photo scrolls away before the colors do, so a small copy stays at the top while picking.
  let photoGone = false;
  let picking = false;
  const update = () => {
    const on = photoGone && picking;
    peek.classList.toggle("is-shown", on);
    document.documentElement.classList.toggle("has-peek", on);
  };
  new IntersectionObserver(([e]) => { photoGone = !e.isIntersecting && e.boundingClientRect.top < 0; update(); }, { rootMargin: "-120px 0px 0px" }).observe($(".gallery"));
  new IntersectionObserver(([e]) => { picking = e.isIntersecting; update(); }, { rootMargin: "-140px 0px -80px" }).observe(picker);

  // The browser can bring back an earlier pick after a refresh or the back button.
  const kept = $("input:checked", picker);
  if (kept && kept.value !== AS_SHOWN) { color = kept.value; show(); }
} else {
  // No colors to pick: the small pictures under the photo still need to open.
  const slides = $$("[data-view-slide]");
  const buttons = $$("[data-view]");
  const press = (n) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
  buttons.forEach((b, i) => b.addEventListener("click", () => { showSlide(slides[i]); press(i); }));
  onExtra(() => press(-1));
}
