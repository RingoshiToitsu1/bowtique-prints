// What Facebook and text messages show when someone shares a product.
import site from "../data/site.json";
import { to } from "./links.js";

const full = (path) => (site.domain ? new URL(to(path), site.domain).href : to(path));
export const shareInfo = (p) => ({
  title: `${p.name} | Bowtique Prints by Shyla`,
  description: p.photoLabel ? `${p.shortDescription} Inspired design. I'm not connected to the brand.` : p.shortDescription,
  image: full(`/products/share/${p.slug}.jpg`),
  url: full(`/shop/${p.slug}/`),
  short: full(`/${p.slug}`),
});
