import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const site = read("./src/data/site.json");
const products = read("./src/data/products.json");

// Placeholder products and the bag never go in the sitemap.
const leaveOut = ["/bag/", ...products.filter((p) => p.status === "placeholder").map((p) => `/shop/${p.slug}/`)];

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  // The web address comes from site.json. No domain means no sitemap and no canonical links.
  site: site.domain ?? undefined,
  // Only the GitHub viewing link sets this. A normal build sits at the top of the address.
  base: process.env.BASE_PATH || "/",
  integrations: site.domain
    ? [sitemap({ filter: (page) => !leaveOut.includes(new URL(page).pathname) })]
    : [],
  build: { inlineStylesheets: "always" },
  devToolbar: { enabled: false },
});
