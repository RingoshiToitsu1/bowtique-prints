import { AS_SHOWN, photoFile } from "./photos.js";
// Checks products.json. Every problem is written so a non-developer can fix it.
const STATUSES = ["placeholder", "active", "sold-out", "hidden"];
// Short links can't use an address the site already has.
const TAKEN = ["404", "about", "bag", "contact", "custom", "faq", "index", "privacy", "products", "share", "shipping-returns", "shop", "videos"];
const isText = (v) => typeof v === "string" && v.trim() !== "";

export function validateProducts(products, categoryIds, photoFiles, colorPhotoFiles, photoColors, videoFiles) {
  const problems = [];
  if (!Array.isArray(products)) throw new Error("products.json must be a list: it starts with [ and ends with ].");
  const seen = new Set();

  const links = new Set();
  products.forEach((p, i) => {
    const who = isText(p?.slug) ? `"${p.slug}"` : isText(p?.name) ? `"${p.name}"` : `Product number ${i + 1}`;
    const bad = (field, message) => problems.push(`${who}, field "${field}": ${message}`);

    if (!isText(p?.slug)) bad("slug", "is missing. Add a short web address, like \"pink-star-fidget\".");
    else {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) bad("slug", "use only lowercase letters, numbers and single hyphens.");
      if (seen.has(p.slug)) bad("slug", "is used by more than one product. Each one needs its own.");
      seen.add(p.slug);
    }
    if (p?.shortLinks !== undefined && !Array.isArray(p.shortLinks)) bad("shortLinks", "must be a list, or leave it out.");
    else for (const link of [p?.slug, ...(p?.shortLinks ?? [])]) {
      if (!isText(link)) continue;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(link)) bad("shortLinks", `"${link}": use only lowercase letters, numbers and single hyphens.`);
      if (TAKEN.includes(link)) bad("shortLinks", `"${link}" is already a page on the site.`);
      if (links.has(link)) bad("shortLinks", `"${link}" is used twice.`);
      links.add(link);
    }
    if (!STATUSES.includes(p?.status)) bad("status", `is "${p?.status}". Use one of: ${STATUSES.join(", ")}.`);
    if (!categoryIds.includes(p?.category)) bad("category", `is "${p?.category}". Use one of: ${categoryIds.join(", ")}.`);
    for (const field of ["name", "shortDescription", "description"]) if (!isText(p?.[field])) bad(field, "is missing or empty.");
    if (isText(p?.shortDescription) && p.shortDescription.length > 90)
      bad("shortDescription", `is ${p.shortDescription.length} characters. Keep it to 90 or fewer.`);
    if (p?.priceCents !== null && !(Number.isInteger(p?.priceCents) && p.priceCents > 0))
      bad("priceCents", `is ${JSON.stringify(p?.priceCents)}. Use whole cents with no quotes (1250 means $12.50), or null if there is no price yet.`);
    if (!isText(p?.notice)) bad("notice", "is empty. Every product needs age and small-parts wording.");
    if (typeof p?.featured !== "boolean") bad("featured", "must be true or false, with no quotes.");

    if (!Array.isArray(p?.options)) bad("options", "must be a list. Use [] if there are no choices.");
    else {
      const names = new Set();
      p.options.forEach((o) => {
        if (isText(o?.name) && o.values === "all-colors") { /* every color in colors.json */ }
        else if (!isText(o?.name) || !Array.isArray(o?.values) || !o.values.length || !o.values.every(isText))
          bad("options", "each choice needs a name and at least one value, or \"all-colors\".");
        else if (new Set(o.values).size !== o.values.length) bad("options", `"${o.name}" lists the same value twice.`);
        if (names.has(o?.name)) bad("options", `"${o.name}" appears twice.`);
        names.add(o?.name);
      });
    }

    if (p?.pack !== undefined) {
      const { size, colors } = p.pack ?? {};
      const good = Number.isInteger(size) && size > 0 && Array.isArray(colors) && colors.length &&
        colors.every((c) => isText(c?.name) && !c.name.includes(",") && Array.isArray(c.swatch) && c.swatch.length && c.swatch.every((s) => /^#[0-9a-f]{6}$/i.test(s)) && Number.isInteger(c.mix) && c.mix >= 0);
      if (!good) bad("pack", "needs a size, and colors that each have a name (no commas), a swatch like [\"#f4a3c0\"] and a mix number.");
      else if (colors.reduce((t, c) => t + c.mix, 0) !== size) bad("pack", `the mix numbers must add up to ${size}.`);
      if (p.options?.length) bad("options", "a pack picks its own colors, so use [].");
    }

    if (!Array.isArray(p?.photos)) bad("photos", "must be a list. Use [] if there are no photos yet.");
    else p.photos.forEach((photo) => {
      if (!isText(photo?.file)) return bad("photos", "a photo has no file name.");
      if (!photoFiles.includes(photo.file))
        bad("photos", `"${photo.file}" isn't in src/assets/products/. Check the spelling and capital letters.`);
      if (!isText(photo.alt)) bad("photos", `"${photo.file}" has no alt text. Say what the photo shows in one line.`);
    });

    if (p?.views !== undefined) {
      if (!Array.isArray(p.views) || !p.views.length) bad("views", "must be a list with at least one photo, or leave it out.");
      else p.views.forEach((v) => {
        if (!isText(v?.photo)) return bad("views", "a view has no photo name.");
        if (p.views.length > 1 && !isText(v.label)) bad("views", `"${v.photo}" needs a label for its button, like "Closed".`);
        if (v.realColor && !photoColors.includes(v.realColor)) bad("views", `"${v.photo}": realColor "${v.realColor}" isn't one of the colors with photos.`);
        const missing = [AS_SHOWN, ...(v.sameInEveryColor ? [] : photoColors)].map((c) => photoFile(v.photo, c)).filter((f) => !colorPhotoFiles.includes(f));
        if (missing.length) bad("views", `missing from public/products/: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` and ${missing.length - 3} more` : ""}.`);
      });
    }

    if (p?.gallery !== undefined) {
      if (!Array.isArray(p.gallery)) bad("gallery", "must be a list, or leave it out.");
      else p.gallery.forEach((g) => {
        const name = g?.photo ?? g?.video;
        if (!isText(name)) return bad("gallery", "each item needs a photo or a video name.");
        const needed = g.video ? [`${name}.mp4`, `${name}-poster.webp`] : [photoFile(name, AS_SHOWN)];
        for (const f of needed) if (!(g.video ? videoFiles : colorPhotoFiles).includes(f)) bad("gallery", `"${f}" isn't in public/${g.video ? "videos" : "products"}/.`);
        if (!isText(g.alt)) bad("gallery", `"${name}" has no alt text. Say what it shows in one line.`);
      });
    }

    if (p?.details?.size !== null && !isText(p?.details?.size)) bad("details.size", "is empty. Type a size, or use null to leave it off the page.");
    for (const field of ["material", "care"]) if (!isText(p?.details?.[field])) bad(`details.${field}`, "is missing or empty.");
  });

  if (problems.length)
    throw new Error(`\n\nproducts.json needs fixing before the site can build:\n\n${problems.map((x) => `  - ${x}`).join("\n")}\n`);
}
