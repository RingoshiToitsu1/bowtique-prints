// Products with a "launchNote" are held back: the normal build leaves out their pages, photos and videos.
// `npm run build:preview` includes them, for private previews only.
export const showHeld = process.env.SHOW_HELD === "1";
export const isLeftOut = (p) => p.status === "hidden" || (Boolean(p.launchNote) && !showHeld);

const media = (p) => [...(p.views ?? []).map((v) => v.photo), ...(p.gallery ?? []).map((g) => g.photo ?? g.video)];

// Photo and video names used only by products that are left out.
export function leftOutMedia(products) {
  const used = new Set(products.filter((p) => !isLeftOut(p)).flatMap(media));
  return [...new Set(products.filter(isLeftOut).flatMap(media))].filter((name) => !used.has(name));
}
