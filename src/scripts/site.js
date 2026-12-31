// Runs on every page: the bag count and the mobile menu.
import { count, onChange } from "../lib/bag.js";
import { $, readJson } from "./dom.js";

const statuses = readJson("product-status");
const badge = $("[data-bag-count]");
const spoken = $("[data-bag-spoken]");

function showCount() {
  const n = count(statuses);
  badge.hidden = n === 0;
  badge.textContent = n > 99 ? "99+" : String(n);
  spoken.textContent = n === 0 ? ", empty" : `, ${n} ${n === 1 ? "item" : "items"}`;
}
showCount();
onChange(showCount);

const button = $("[data-menu-button]");
const menu = $("#menu");
const setMenu = (open) => {
  button.setAttribute("aria-expanded", String(open));
  menu.classList.toggle("is-open", open);
};
button.addEventListener("click", () => setMenu(button.getAttribute("aria-expanded") !== "true"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && button.getAttribute("aria-expanded") === "true") { setMenu(false); button.focus(); }
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-header]")) setMenu(false);
});
