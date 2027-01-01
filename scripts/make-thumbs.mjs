// Makes the small pictures for the photo row under a product. Runs by itself before every build.
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import sharp from "sharp";
import { isLeftOut } from "../src/lib/held.js";

const root = new URL("../public/", import.meta.url);
const products = JSON.parse(readFileSync(new URL("../src/data/products.json", import.meta.url), "utf8"));
mkdirSync(new URL("products/thumbs/", root), { recursive: true });
for (const p of products) {
  if (!p.gallery?.length) continue;
  const wanted = p.gallery.map((g) => (g.video ? [g.video, `videos/${g.video}-poster.webp`] : [g.photo, `products/${g.photo}-original.webp`]));
  if (p.views?.length === 1) wanted.push([p.views[0].photo, `products/${p.views[0].photo}-original.webp`]);
  for (const [name, from] of wanted) {
    const file = new URL(`products/thumbs/${name}.webp`, root);
    // A missing original is reported by the product check, with a clearer message.
    if (!existsSync(file) && existsSync(new URL(from, root)))
      await sharp(new URL(from, root).pathname).resize(160, 160, { fit: "cover" }).webp({ quality: 80 }).toFile(file.pathname);
  }
}

// The wide picture (1200 x 630) Facebook and text messages show for a shared product.
// The product sits in the middle, so previews that crop to a square still show all of it. The logo goes to the side.
const W = 1200, H = 630, SIDE = (W - H) / 2, FADE = 36;
const shareDir = new URL("products/share/", root);
rmSync(shareDir, { recursive: true, force: true });
mkdirSync(shareDir, { recursive: true });
const brand = (name) => new URL(`../src/assets/brand/${name}`, import.meta.url).pathname;
const logo = await sharp(brand("logo-clear.png")).trim().resize(236, 236, { fit: "inside" }).toBuffer();
// Softens the photo's left and right edges, so its concrete runs on to the sides.
const soften = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${H}" height="${H}"><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="${FADE / H}" stop-color="#fff"/><stop offset="${1 - FADE / H}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><rect width="${H}" height="${H}" fill="url(#g)"/></svg>`);
for (const p of products) {
  const from = p.views?.length && new URL(`products/${p.views[0].photo}-original.webp`, root);
  if (!from || isLeftOut(p) || !existsSync(from)) continue;
  const photo = await sharp(from.pathname).resize(H, H).removeAlpha().toBuffer();
  // The concrete beside the product: the photo's own thin edge, stretched and blurred, with a little grain on top.
  const side = async (left) => {
    const edge = await sharp(photo).extract({ left, top: 0, width: 16, height: H }).toBuffer();
    const stretched = await sharp(edge).resize(SIDE + FADE, H, { fit: "fill", kernel: "cubic" }).toBuffer();
    return sharp(stretched).blur(16).toBuffer();
  };
  const grain = await sharp({ create: { width: W, height: H, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 9 } } }).blur(0.7).png().toBuffer();
  const sides = await sharp({ create: { width: W, height: H, channels: 3, background: "#b9b6b1" } })
    .composite([{ input: await side(0), left: 0, top: 0 }, { input: await side(H - 16), left: W - SIDE - FADE, top: 0 }, { input: grain, blend: "soft-light" }]).png().toBuffer();
  const center = await sharp(photo).ensureAlpha().composite([{ input: soften, blend: "dest-in" }]).png().toBuffer();
  const wide = await sharp(sides).composite([{ input: center, left: SIDE, top: 0 }]).png().toBuffer();
  const layers = [{ input: logo, left: W - 236 - 26, top: H - 236 - 22 }];
  if (p.photoLabel === "Inspired design") layers.push({ input: brand("inspired-label.png"), left: (W - 220) / 2, top: 18 });
  await sharp(wide).composite(layers).jpeg({ quality: 86, progressive: false }).toFile(new URL(`${p.slug}.jpg`, shareDir).pathname);
}

// Every other page shows the banner. The shop page shows a grid of products (the inspired ones are left out).
const banner = await sharp(brand("banner.png")).resize({ width: 1150 }).toBuffer({ resolveWithObject: true });
await sharp({ create: { width: W, height: H, channels: 3, background: "#FFEAF2" } })
  .composite([{ input: banner.data, left: Math.round((W - banner.info.width) / 2), top: Math.round((H - banner.info.height) / 2) }])
  .jpeg({ quality: 88, progressive: false }).toFile(new URL("site-home.jpg", shareDir).pathname);

const TILE = 285, GAP_X = 12, GAP_Y = 20;
const shown = products.filter((p) => p.views?.length && !p.photoLabel && !isLeftOut(p) && existsSync(new URL(`products/${p.views[0].photo}-original.webp`, root))).slice(0, 8);
const corners = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}"><rect width="${TILE}" height="${TILE}" rx="26"/></svg>`);
const tiles = await Promise.all(shown.map(async (p, i) => ({
  input: await sharp(new URL(`products/${p.views[0].photo}-original.webp`, root).pathname).resize(TILE, TILE).ensureAlpha().composite([{ input: corners, blend: "dest-in" }]).png().toBuffer(),
  left: GAP_X + (i % 4) * (TILE + GAP_X), top: GAP_Y + Math.floor(i / 4) * (TILE + GAP_Y),
})));
await sharp({ create: { width: W, height: H, channels: 3, background: "#FFC9DD" } }).composite(tiles).jpeg({ quality: 86, progressive: false }).toFile(new URL("site-shop.jpg", shareDir).pathname);
