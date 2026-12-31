// The filament colors from colors.json. A product with "values": "all-colors" offers every available one.
import raw from "../data/colors.json";

const names = raw.map((c) => c.name);
raw.forEach((c, i) => {
  const ok = typeof c.name === "string" && c.name && typeof c.group === "string" && typeof c.available === "boolean" && typeof c.photos === "boolean" &&
    Array.isArray(c.swatch) && c.swatch.length > 0 && c.swatch.every((s) => /^#[0-9a-f]{6}$/i.test(s));
  if (!ok) throw new Error(`colors.json, color ${i + 1} ("${c.name}"): it needs a name, a group, at least one swatch like "#f4a3c0", and available and photos each set to true or false.`);
  if (names.indexOf(c.name) !== i) throw new Error(`colors.json: "${c.name}" is listed twice.`);
});

export const colors = raw.filter((c) => c.available);
export const colorNames = colors.map((c) => c.name);
// Colors that have a picture of every product.
export const photoColors = colors.filter((c) => c.photos).map((c) => c.name);
export const findColor = (name) => raw.find((c) => c.name === name);

// One color fills the dot. Two or more share it.
export const swatchStyle = ({ swatch }) =>
  `background: ${swatch.length === 1 ? swatch[0] : `linear-gradient(120deg, ${swatch.join(", ")})`}`;
