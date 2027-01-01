// The colors picked for a pack, as one line of text: "2 Light pink, 1 Red".
export const PACK = "Colors";
export const packText = (picks) => picks.filter(([, n]) => n > 0).map(([name, n]) => `${n} ${name}`).join(", ");

// Is this text a full pack of colors we still offer?
export function isFullPack(text, pack) {
  if (typeof text !== "string") return false;
  let total = 0;
  for (const part of text.split(", ")) {
    const [, n, name] = part.match(/^(\d+) (.+)$/) ?? [];
    if (!n || !pack.colors.some((c) => c.name === name)) return false;
    total += Number(n);
  }
  return total === pack.size;
}
