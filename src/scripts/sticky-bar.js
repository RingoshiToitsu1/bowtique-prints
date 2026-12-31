// Shows the slim "Shop the prints" bar on phones once the first button has scrolled away.
import { $, $$ } from "./dom.js";

const bar = $("[data-sticky]");
const hero = $("[data-hero-button]");
const enders = $$("[data-final-button], footer");
let pastHero = false;
const visible = new Set();

const update = () => {
  const show = pastHero && visible.size === 0;
  bar.classList.toggle("is-shown", show);
  document.documentElement.classList.toggle("has-bar", show);
};
new IntersectionObserver(([entry]) => {
  pastHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
  update();
}).observe(hero);
const endWatcher = new IntersectionObserver((entries) => {
  entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
  update();
});
enders.forEach((e) => endWatcher.observe(e));
