// npm run check:launch — builds the site, then lists everything still unfinished.
import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url);
try { execSync("npm run build", { cwd: root, stdio: "pipe" }); console.log("The site builds.\n"); }
catch (e) { console.error(`${e.stdout}${e.stderr}\nThe site doesn't build yet. Fix that first.`); process.exit(1); }

const read = (file) => JSON.parse(readFileSync(new URL(file, root), "utf8"));
const todo = [];
const add = (file, field, what) => todo.push({ file, field, what });

// Every [FILL IN] in the two data files.
function walk(file, value, path) {
  if (typeof value === "string") for (const gap of value.match(/\[FILL IN[^\]]*\]/g) ?? []) add(file, path, gap);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(file, v, `${path}[${v?.slug ?? v?.question ?? v?.heading ?? i + 1}]`));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(file, v, path ? `${path}.${k}` : k);
}
const SITE = "src/data/site.json", PRODUCTS = "src/data/products.json";
const site = read(SITE), products = read(PRODUCTS).filter((p) => p.status !== "hidden");
walk(SITE, site, "");
products.forEach((p) => walk(PRODUCTS, p, p.slug));

for (const p of products) {
  if (p.status === "placeholder") add(PRODUCTS, `${p.slug}.status`, "Placeholder product. Swap in a real one, or hide it.");
  if (p.priceCents === null) add(PRODUCTS, `${p.slug}.priceCents`, "No price yet.");
  if (p.launchNote) add(PRODUCTS, `${p.slug}.launchNote`, p.launchNote);
  if (!p.photos.length && !p.views?.length) add(PRODUCTS, `${p.slug}.photos`, "No photos yet.");
}
if (!products.length) add(PRODUCTS, "(whole file)", "There are no products to show.");
if (!site.contact.facebookChatUrl && !site.contact.email)
  add(SITE, "contact.facebookChatUrl or contact.email", "No direct way to message Shyla. Customers are sent to the Facebook page instead.");
if (!site.contact.facebookPageUrl) add(SITE, "contact.facebookPageUrl", "No Facebook page link for the footer.");
if (!site.domain) add(SITE, "domain", "No web address yet.");

// Anything typed straight into a page instead of the data files.
for (const dir of ["src/pages", "src/components", "src/layouts"])
  for (const file of readdirSync(new URL(dir, root), { recursive: true }))
    if (String(file).endsWith(".astro"))
      readFileSync(new URL(join(dir, String(file)), root), "utf8").split("\n").forEach((line, i) => {
        for (const gap of line.match(/\[FILL IN: [^…\]]+\]/g) ?? []) add(join(dir, String(file)), `line ${i + 1}`, gap);
      });

if (!todo.length) {
  console.log(site.launched ? "Nothing left to fill in. You're ready." : 'Nothing left to fill in. Set "launched" to true in src/data/site.json, then build and upload.');
  process.exit(0);
}
let last = "";
for (const t of todo) {
  if (t.file !== last) console.log(`${last ? "\n" : ""}${t.file}`);
  last = t.file;
  console.log(`  - ${t.field}\n      ${t.what}`);
}
console.log(`\n${todo.length} things left before launch.`);
process.exit(1);
