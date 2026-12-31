// The big photo area: which picture or video is showing. A clip downloads only when it's opened.
import { $$ } from "./dom.js";

const slides = $$(".gallery .slide");
const extras = $$("[data-extra]");
const extraSlides = $$("[data-extra-slide]");
const still = matchMedia("(prefers-reduced-motion: reduce)");

// Clips play while they're open and on screen, unless the visitor paused them or asked for less motion.
const clips = $$("[data-extra-slide] video").map((video) => {
  const clip = { video, onScreen: false, stopped: false, ours: false };
  clip.update = () => {
    const open = video.closest(".slide").classList.contains("is-current");
    if (open && !video.poster) video.poster = video.dataset.poster;
    if (open && clip.onScreen && !clip.stopped && !still.matches) video.play().catch(() => {});
    else if (!video.paused && !(open && clip.onScreen)) { clip.ours = true; video.pause(); }
  };
  video.addEventListener("pause", () => { if (!clip.ours) clip.stopped = true; clip.ours = false; });
  video.addEventListener("play", () => { clip.stopped = false; });
  new IntersectionObserver(([e]) => { clip.onScreen = e.isIntersecting; clip.update(); }, { threshold: 0.4 }).observe(video);
  return clip;
});

export function showSlide(slide) {
  slides.forEach((s) => s.classList.toggle("is-current", s === slide));
  extras.forEach((b, i) => b.setAttribute("aria-pressed", String(extraSlides[i] === slide)));
  clips.forEach((c) => { if (c.video.closest(".slide") === slide) c.stopped = false; c.update(); });
}
export const onExtra = (then) => extras.forEach((b, i) => b.addEventListener("click", () => { showSlide(extraSlides[i]); then(); }));
