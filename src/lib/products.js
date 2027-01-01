// Loads and checks every product. Used while the site is being built, not in the browser.
import { getImage } from "astro:assets";
import raw from "../data/products.json";
import site from "../data/site.json";
import { categories } from "./categories.js";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { colorNames, photoColors } from "./colors.js";
import { to } from "./links.js";
import { isLeftOut } from "./held.js";
import { AS_SHOWN, photoFile } from "./photos.js";
import { validateProducts } from "./validate-products.js";

const files = import.meta.glob("../assets/products/*.{jpg,jpeg,png,JPG,JPEG,PNG}", { eager: true, import: "default" });
const photos = Object.fromEntries(Object.entries(files).map(([path, image]) => [path.split("/").pop(), image]));

const colorPhotoFiles = readdirSync(join(process.cwd(), "public/products"));
const videoFiles = readdirSync(join(process.cwd(), "public/videos"));
validateProducts(raw, categories.map((c) => c.id), Object.keys(photos), colorPhotoFiles, photoColors, videoFiles);

// The real photo of each view, for cards and the first look at a product.
const viewPhoto = (p, v) => ({ src: to(`/products/${photoFile(v.photo, AS_SHOWN)}`), alt: v.label ? `${p.name}, ${v.label.toLowerCase()}` : p.name });

// Real extra photos and short clips. They never change with the color picker.
const thumb = (name) => to(`/products/thumbs/${name}.webp`);
const galleryItem = (g) => g.video
  ? { video: to(`/videos/${g.video}.mp4`), poster: to(`/videos/${g.video}-poster.webp`), thumb: thumb(g.video), alt: g.alt }
  : { src: to(`/products/${photoFile(g.photo, AS_SHOWN)}`), thumb: thumb(g.photo), alt: g.alt };

export const products = raw
  .filter((p) => !isLeftOut(p))
  .map((p) => ({
    ...p,
    options: p.options.map((o) => (o.values === "all-colors" ? { ...o, values: p.views ? [AS_SHOWN, ...colorNames] : colorNames } : o)),
    gallery: (p.gallery ?? []).map(galleryItem),
    mainThumb: p.gallery && p.views?.length === 1 ? thumb(p.views[0].photo) : null,
    photos: p.views ? p.views.map((v) => viewPhoto(p, v)) : p.photos.map((photo) => ({ ...photo, image: photos[photo.file] })),
  }));

export const featured = products.filter((p) => p.featured).slice(0, 4);

// Just enough for the bag count on every page.
export const statusMap = Object.fromEntries(products.map((p) => [p.slug, p.status]));

// What the bag page needs to show names, prices and photos.
export async function bagCatalogue() {
  const entries = await Promise.all(
    products.map(async (p) => {
      const main = p.photos[0];
      const thumb = main?.src ? main.src : main ? (await getImage({ src: main.image, width: 240, height: 240, format: "webp" })).src : null;
      return [p.slug, { name: p.name, status: p.status, priceCents: p.priceCents, options: p.options, pack: p.pack, thumb, alt: main?.alt ?? "", view: p.views?.[0].photo }];
    }),
  );
  return Object.fromEntries(entries);
}

// The only site settings the browser needs.
export const publicSite = { checkout: site.checkout, currency: site.currency, contact: site.contact };
