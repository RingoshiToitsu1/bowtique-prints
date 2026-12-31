// Makes the small pictures for the photo row under a product. Runs by itself before every build.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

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
