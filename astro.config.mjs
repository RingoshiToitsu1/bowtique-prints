import { readFileSync, readdirSync, rmSync } from "node:fs";
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { leftOutMedia } from "./src/lib/held.js";

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const site = read("./src/data/site.json");
const products = read("./src/data/products.json");

// Placeholder products and the bag never go in the sitemap.
const leaveOut = ["/bag/", ...products.flatMap((p) => [p.slug, ...(p.shortLinks ?? [])].map((s) => `/${s}/`)), ...products.filter((p) => p.status === "placeholder").map((p) => `/shop/${p.slug}/`)];

// Photos and videos of held-back products are taken out of the finished site too.
const dropHeldMedia = {
  name: "drop-held-media",
  hooks: {
    "astro:build:done": ({ dir }) => {
      const names = leftOutMedia(products);
      for (const folder of ["products/", "products/thumbs/", "videos/"])
        for (const file of readdirSync(new URL(folder, dir)))
          if (names.some((n) => file.startsWith(`${n}-`) || file.startsWith(`${n}.`))) rmSync(new URL(folder + file, dir));
    },
  },
};

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  // The web address comes from site.json. No domain means no sitemap and no canonical links.
  site: site.domain ?? undefined,
  // Only the GitHub viewing link sets this. A normal build sits at the top of the address.
  base: process.env.BASE_PATH || "/",
  integrations: [
    dropHeldMedia,
    ...(site.domain ? [sitemap({ filter: (page) => !leaveOut.includes(new URL(page).pathname) })] : []),
  ],
  build: { inlineStylesheets: "always" },
  devToolbar: { enabled: false },
});
