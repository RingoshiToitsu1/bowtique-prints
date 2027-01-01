# Bowtique Prints by Shyla

The website for Bowtique Prints. Customers pick prints, put them in a bag, and send Shyla a message to order. No payment is taken on the site.

Built with **Astro 7.5.5**. Needs **Node.js 22.23.4 or newer** (free from nodejs.org).

## Run it on your computer

Open a terminal in this folder. The first time only:

```
npm install
```

If npm mentions vulnerabilities, leave them. On 30 December 2026 they were all in a tool that only runs on your computer during a build, not in the finished site. Don't run `npm audit fix --force`: it swaps in a much older Astro.

To see the site while you work on it (it opens at http://localhost:4321):

```
npm run dev
```

To make the finished site, ready to upload:

```
npm run build
```

The finished site is the `dist` folder. Any static host works (Netlify, Cloudflare Pages, and so on). A normal build sits at the top of a web address, like `yourshop.com`.

## The GitHub viewing link

`.github/workflows/deploy.yml` rebuilds the site and puts it on GitHub Pages whenever `main` changes. In the repo, go to Settings, then Pages, and set Source to "GitHub Actions". On a free GitHub plan the repo has to be public for this to work.

## The logo

The logo files:

- **`src/assets/brand/logo-clear.png`** (the wide plaque, see-through background) is the one in the header and footer.
- **`public/share-1200x630.jpg`** shows when people share any page that isn't a product.
- It's also in the corner of every product share picture (`public/share/`, made on every build).
- **`src/assets/brand/logo-round.png`** (the old round logo) isn't shown on the site. It's kept as the source of the small icons.
- **Browser tab and phone icons:** `public/favicon.png` and `public/apple-touch-icon.png`, both made from the round logo.

For Shyla's photo on the About page, save `shyla.jpg` or `shyla.png` in `src/assets/brand/`.

## The homepage banner

The big picture on the homepage is `src/assets/brand/banner.png`. Its words get 3D printed when the page opens. That uses layers that match this exact banner, in `src/assets/brand/3d/`. If you change the banner, new layers are needed: no words, white base only, and words only, all lined up. Until then, turn the printing off by adding `animate={false}` to `<PrintedBanner … />` in `src/pages/index.astro`. Swap that file to change it. Remove it and the first featured product photo shows there instead. If the picture changes, update its description too: `bannerAlt` in `src/data/site.json`.

## Add a product

Open `src/data/products.json`. Copy one whole product, from `{` to `}`, paste it after the last one with a comma between them, and change it.

| Field | What to put |
|---|---|
| `slug` | The web address, like `pink-star-fidget`. Lowercase, hyphens, never used twice. |
| `status` | `active`, `sold-out`, `hidden` or `placeholder` |
| `category` | `fidgets`, `can-holders`, `keychains` or `extras` (anything that doesn't fit the first three) |
| `name` | The product name |
| `priceCents` | The price in cents, no quotes. `1250` shows as $12.50. |
| `shortDescription` | One line, 90 characters or fewer |
| `description` | The longer description |
| `options` | Choices, like `[{ "name": "Color", "values": ["Pink", "White"] }]`, or `[]`. Every choice costs the same. A different price needs its own product. |
| `photos` | `[{ "file": "pink-star-fidget-1.jpg", "alt": "Pink star fidget, front" }]`, or `[]` |
| `details` | `size`, `material` and `care`. Set `size` to `null` to leave it off the page. |
| `notice` | Age and small-parts wording. Every product needs one. It prints exactly as you type it. |
| `featured` | `true` marks a favorite. If the homepage banner is ever removed, the first favorite with a photo shows there. |
| `views` | Optional. Color photos, for products whose picture changes with the color. See "Color photos" below. |
| `gallery` | Optional. Real extra photos and short videos. See "Extra photos and videos" below. |
| `photoLabel` | Optional. A few words shown on every photo of the product, like "Inspired design". |
| `launchNote` | Optional. Holds a product back. While it's there, `npm run build` leaves out the product, its photos and its videos. Delete the line to let it go live. |

If something is wrong, the build stops and says which product and which field.

## Filament colors

`src/data/colors.json` holds every filament color, copied from the Print Shop Console on 30 December 2026, plus regular Black and Green. It's a copy, so a new spool there needs adding here too.

- **Out of a color?** Change its `available` to `false`. It disappears from every product and the custom form.
- **New color?** Copy a line and change `name`, `group` and `swatch`. Two or more swatch codes make a blended dot.
- **Offer every color on a product:** `"options": [{ "name": "Color", "values": "all-colors" }]`
- **Offer only some:** list the names, spelled the same way: `"values": ["Pink", "Glow Pink"]`. They still get their dots.
- **Two-part prints:** use two choices, like `"Body color"` and `"Handle color"`.

## Color photos

These live in `public/products/` and are used exactly as they are. Each picture is square and named `photo-color.webp`, like `dragon-egg-closed-silk-blue-green.webp`. The real photo ends in `-original.webp`.

In `products.json`, `views` lists each photo:

`"views": [{ "photo": "dragon-egg-closed", "label": "Closed", "realColor": "Silk Blue Purple Black" }]`

- `label` is the button that switches photos. Leave it empty if there's only one.
- Renaming a color? Its photo files keep their old name. Add the new name to `FILE_NAMES` in `src/lib/photos.js` (Silk Red, Hot Pink and Beige are already there).
- `realColor` is the color that was really photographed, so the "Simulated color" label stays off it.
- `sameInEveryColor: true` is for a photo that never changes, like the back of the earrings. It only needs the `-original` file.

A color with `"photos": true` in `colors.json` needs a picture for every view, or the build stops and says which one is missing. Black and Green have no pictures yet, so they show the real photo with a short note.

## Extra photos and videos

`gallery` adds a row of real photos and clips under the main picture. They don't change with the color picker.

`"gallery": [{ "photo": "mints-in-hand", "alt": "Four pink mint fidgets in a palm" }, { "video": "star-spinner-video", "alt": "Moving the star spinner up and down" }]`

- Photos go in `public/products/` as `name-original.webp`, square, 1000x1000.
- Videos go in `public/videos/` as `name.mp4` with a still called `name-poster.webp`. Keep them square, silent and short.
- The small pictures are made for you when the site builds. If you swap a photo but keep its name, delete the old one from `public/products/thumbs/`.
- Clips load only when someone opens them, and don't play by themselves for people who turned on reduced motion.

## Held-back products

Nothing is held back right now. To hold a product back, add a `launchNote` to it in `products.json`. `npm run build` then leaves it out completely. To see it in a private preview:

```
npm run build:preview
```

Never upload that version while something is held back.

## Add photos

Put them in `src/assets/products/`, then list them under `photos`. The first one is the main photo. The site resizes them and doesn't change anything else.

- **Shape:** square. 2000×2000px is best, 1200×1200px at least.
- **File:** sRGB JPG or PNG, under 5 MB, named `slug-1.jpg`, `slug-2.jpg`.
- **Framing:** the whole item, filling 70–80% of the picture, nothing important near the edges.
- **Look:** soft daylight on the same plain white or pale pink backdrop. No text, borders or watermarks.
- **Shots:** 1 front, 2 angle, 3 in the hand, 4 close-up, 5 in use. Aim for three or more. Use a plain, unbranded can with can holders.
- **Accuracy:** color, shape and details must match what the buyer gets.
- **Alt text:** one line saying what's shown: "[Color] [item], [view]".

## Edit contact details, policies and wording

All in `src/data/site.json`:

- `contact`: `facebookPageUrl`, `facebookChatUrl` (usually `https://m.me/` plus the page name) and `email`. Put each in quotes. Leave `null` for any you don't use.
- `payment`: the Venmo and Cash App links. Check both after any change.
- `replyTime`, `home`, `about`, `faq`, `shippingReturns`, `privacy`: the words on those pages.

Anything that says `[FILL IN: …]` shows on the site in a dashed box until you replace the whole thing, brackets included.

## Launch

1. See everything that's still missing:

```
npm run check:launch
```

2. Fill it in. Set `domain` in `site.json` to the full address, like `"https://yourshop.com"`.
3. Set `launched` to `true`. Until then, every page tells Google not to list it.
4. Run `npm run build` and upload the `dist` folder.

The site is on GitHub Pages at bowtique.shop. Every push to `main` builds it and puts it up by itself.

## Add online payment later

Ordering goes through one swappable file, so the pages don't change:

1. Write a new file in `src/lib/checkout/`, shaped like `message.js`. Its `start` returns `{ type: "redirect", url }`.
2. Import it in `src/lib/checkout/index.js` and add it to the `adapters` list there.
3. Change `checkout` in `site.json` to its `id`.

Custom requests keep using messages. Before switching, a developer needs to know:

- **Prices from the browser can't be trusted.** The payment provider must use its own saved prices, or a server must recheck them.
- **Secret keys never go in this project.** Everything here is public once it's uploaded.
- **Change the words at the same time:** the ordering steps on the landing page, the payment FAQ and the privacy page.

## Reviews

There's no reviews section, on purpose. Once you have real reviews and permission to use them, add a section to `src/pages/index.astro` between "Hi, I'm Shyla" and "Good to know". Use people's real words. Don't add star ratings to the hidden search data in `src/pages/[slug].astro`.

## The 3D look

The frames, header edge, bow and nozzle in `src/assets/brand/3d/` were cut from the logo and banner. Colors are in `src/styles/tokens.css`; `--hot` is the logo's lettering pink.

## The filament pointer

Everyone sees a short strand hanging out of the banner's nozzle. It's a still picture made in Blender from the banner's own model: `hang-shadow.png`, `hang.png` and `collar.png` (the front of the nozzle's end, over the strand's top). `hang-shadow-nowords.png` is its shadow while the sign is still blank. `hang.json` says where they sit on the banner and gives the strand's exact shape.

On the homepage, with a mouse, that same strand comes alive as a 3D tube, and the pointer is its tip (`src/scripts/filament.js`). `matcap.png` is a ball of the same material in the same light, and gives the tube its shine. It catches on photos, buttons and words as you scroll: `src/scripts/snags.js` finds what it can catch on, and `src/scripts/drape.js` is the physics (check it with `node tests/drape.test.mjs`). Phones, tablets, keyboards, people who ask for less motion and browsers without WebGL keep the still picture. To turn the moving part off, delete the `import "../scripts/filament.js"` line in `src/pages/index.astro`. If the banner art changes, these pictures have to change with it.

## Fonts

Great Vibes and Nunito Sans, both under the SIL Open Font License, stored with the site.

## The Valentine's Day drop

The homepage section and its words are under `drop` in `src/data/site.json`. `product` is the slug it shows. After `lastDay`, the section and the "Valentine's Day drop" labels take themselves off the page. The product stays in the shop until you change its `status` to `hidden` in `products.json`. For another season, change the words, the date and the product, and give that product `"drop": true`.

## Links to one product

A product's address is `bowtique.shop/` plus its slug, like `bowtique.shop/heart-fidgets`. To add more links that forward there, give the product `"shortLinks": ["heart-fidget", "valentines"]`. Facebook and text messages show the product's photo, which is made by itself on every build. The "Share this print" button on each product page copies the short link, or opens the share menu on a phone.

## Packs where people pick the colors

Give a product a `pack`, like the heart fidgets have: `size` is how many are in it, and each color has a `name`, a `swatch` for the dot, and `mix`, how many of it "Pick a mix for me" gives. The mix numbers add up to `size`. To stop offering a color, delete it and fix the mix numbers.

## The can holder's show

On a real arrival at the homepage (or a refresh), a small can holder pushes the logo into the header, jumps, swings from the "Shop the prints" button and lands on his stand in the banner. Then he stays there and blinks a few times. A tap, a click or Escape skips it. People who ask for less motion, save data, or come from another page of the site just see the finished page.

- `src/scripts/buddy.js` runs it. `src/scripts/stunt.js` is the live jump and swing. `src/components/BuddyHead.astro` decides if it may run.
- The pictures in `src/assets/buddy/` are rendered in Blender and packed by `scripts/pack-buddy.py`.
- To turn it off, take `<BuddyHead />` out of `src/pages/index.astro`. He stays on the banner.
