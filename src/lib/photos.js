// Color photos. They're named photo-color.webp, like dragon-egg-closed-silk-rainbow.webp, and live in public/products/.
// Shared by the pages and the browser scripts.
export const AS_SHOWN = "As photographed"; // the real, unedited photo
export const colorSlug = (name) => (name === AS_SHOWN ? "original" : name.toLowerCase().replaceAll(" ", "-"));
export const photoFile = (photo, colorName) => `${photo}-${colorSlug(colorName)}.webp`;
