// Color photos. They're named photo-color.webp, like dragon-egg-closed-silk-blue-green.webp, and live in public/products/.
// Shared by the pages and the browser scripts.
export const AS_SHOWN = "As photographed"; // the real, unedited photo
// Colors whose photo files still use the filament's own name.
const FILE_NAMES = { "Silk Red": "silk-true", "Hot Pink": "rilievo-magenta", "Beige": "wood-color" };
export const colorSlug = (name) => (name === AS_SHOWN ? "original" : FILE_NAMES[name] ?? name.toLowerCase().replaceAll(" ", "-"));
export const photoFile = (photo, colorName) => `${photo}-${colorSlug(colorName)}.webp`;
