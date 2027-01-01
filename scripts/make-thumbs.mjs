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

// The wide picture Facebook and text messages show for a shared product: its photo beside the logo.
const shareDir = new URL("products/share/", root);
rmSync(shareDir, { recursive: true, force: true });
mkdirSync(shareDir, { recursive: true });
const brand = (name) => new URL(`../src/assets/brand/${name}`, import.meta.url).pathname;
const logo = await sharp(brand("logo-clear.png")).resize(480, 480, { fit: "inside" }).toBuffer();
for (const p of products) {
  const from = p.views?.length && new URL(`products/${p.views[0].photo}-original.webp`, root);
  if (!from || isLeftOut(p) || !existsSync(from)) continue;
  const layers = [
    { input: await sharp(from.pathname).resize(630, 630).toBuffer(), left: 0, top: 0 },
    { input: logo, left: 675, top: 75 },
  ];
  if (p.photoLabel === "Inspired design") layers.push({ input: brand("inspired-label.png"), left: 205, top: 18 });
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#FFE3EE" } }).composite(layers).jpeg({ quality: 88 }).toFile(new URL(`${p.slug}.jpg`, shareDir).pathname);
}
