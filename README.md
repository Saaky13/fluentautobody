# Fluent Auto Body

Website for Fluent Auto Body, a car paint and body shop in San Jose, CA
([@fluent_autobody](https://www.instagram.com/fluent_autobody/)).

Two pages, one shared storage layer, no build step:

| Page | File | What it is |
| --- | --- | --- |
| Customer site | `index.html` | Hero with a live paint-color preview, Instagram reels, services, estimate builder, job tracker, FAQ |
| Shop console | `admin.html` | Estimate requests, booking, and moving each job through its stages |

Live: https://saaky13.github.io/fluentautobody/ and https://saaky13.github.io/fluentautobody/admin.html

## Run it locally

```bash
python3 -m http.server 8124
```

Then open http://localhost:8124/.

## Where things live

- `assets/js/config.js` is the only file to edit for content: shop details, prices, paint colors, which reels show, job stages.
- `assets/js/store.js` is the only file that touches storage. Today it uses the browser's localStorage, so requests and jobs are per-browser. Swap the adapter for a hosted database (Supabase, Firebase) and both pages follow.
- `assets/js/estimate.js` is the estimate builder, `app.js` the reels and tracker, `admin.js` the console.
- `assets/js/booth.js` is the 3D paint booth in the hero (three.js, vendored in `assets/vendor/three`). It loads `assets/models/evo-vi.glb`, lights it with booth light strips and sprays each picked color across the body in the paint shader. `hero.js` is the color and finish picker that drives it. Paint colors and finishes are in `config.js` (`PAINTS`, `FINISHES`).
- To swap the car: compress a `.glb` with `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 1024`, point `MODEL` in `booth.js` at it, and make sure its body material is named `CarPaint` (or change that name in `booth.js`).
- `assets/js/tryon.js` is "See your car in its next color": the visitor adds a photo and an AI image model repaints the car. It talks to the small server in `worker/` (see below).
- `assets/css/site.css` holds the design system; `admin.css` adds the console.

## Credits

- 3D car: "1999 Mitsubishi Lancer Evo VI GSR" by 007 (https://sketchfab.com/tangwang920), licensed CC BY 4.0 according to the file's own metadata. Compressed and repainted for this site. The credit also sits in the page footer, which the licence requires. Before a commercial launch, confirm the uploader had the right to license it, or replace it with a commissioned model or a 3D scan of a Fluent-painted car.
- three.js (MIT), see `assets/vendor/three/LICENSE`.

## AI photo repaint

`index.html` → Cloudflare Worker (`worker/`) → fal.ai image model → back to the page. The worker holds the API key, writes the prompt itself (visitors only choose a color and finish), only answers the site's own addresses, and stops at 6 pictures per visitor and 100 per day for the whole site. It does not store photos. fal.ai receives them, so check its data policy before launch.

The section stays hidden on the live site until `PAINT_API` in `config.js` is set.

**Compare the models.** With a fal.ai key, run `node worker/compare.mjs` from this folder. It repaints the photos in `_test/` (`black.jpg`, `silver.jpg`, `blue.jpg`; not in the repo) with every model in `worker/src/paint.js` and writes `_test/compare/index.html`.

**Turn it on.** In `worker/`:

1. `npx wrangler login`
2. `npx wrangler secret put FAL_KEY` and paste the fal.ai key
3. `npx wrangler deploy`, then put the address it prints, plus `/paint`, into `PAINT_API`

The model and both daily limits are in `worker/wrangler.toml`. Also set a spending limit in the fal.ai account if it offers one.

**Try it locally.** Run `npx wrangler dev --var ORIGINS:http://localhost:8124` in `worker/` with `FAL_KEY=...` in `worker/.dev.vars` (ignored by git). On localhost the page uses `http://localhost:8787/paint` by itself.

## Before this goes in front of customers

1. **Confirm the prices in `config.js`.** Only the $2,600 respray starting price comes from the shop. Every line marked `PLACEHOLDER` (disassembly, SUV/truck, lips, polish, door jambs, each part) is an estimate to replace with Andrew's real numbers.
2. **Decide how estimates arrive.** A static site cannot receive form posts or photo uploads by itself. Out of the box, a finished estimate opens as a pre-filled email or Instagram DM for the customer to send. To get them delivered automatically, create a form endpoint (Formspree, Basin, Getform or similar) and paste its URL into `SHOP.formEndpoint` in `config.js`.
3. **The console has no login and its data is per-browser.** The demo requests and jobs are fictional and labeled `demo`. Use "Clear everything" in the console to remove them. For a console that works across devices, `store.js` needs a hosted backend and sign-in.

## Search (SEO)

Built in: San Jose keyworded title, description and headings, `AutoBodyShop` and `FAQPage` structured data, Open Graph tags and share image, `sitemap.xml`, `robots.txt`, a fast mobile page.

What the site cannot do alone:

1. **Google Business Profile.** Google Maps and the local "map pack" come from a Business Profile, not from the website. Andrew claims and verifies it at https://business.google.com (category "Auto body shop" or "Auto painting"), adds photos, hours and this site's URL, and asks customers for reviews. This is the biggest single lever for "auto paint san jose" searches.
2. **Use the real domain.** The site will rank far better on `fluentautobody.com` than on a `github.io` address. To move it: add a `CNAME` file containing the domain, point the domain's DNS at GitHub Pages, then replace `https://saaky13.github.io/fluentautobody/` with the new address in `index.html` (canonical, Open Graph and structured data), `sitemap.xml` and `robots.txt`.
3. **Search Console.** Add the site at https://search.google.com/search-console and submit `sitemap.xml` so Google indexes it quickly.
4. **Add the address and phone** to the structured data in `index.html` and to the footer once they are public. Matching name, address and phone on the site, the Business Profile and Instagram helps local ranking.
5. **Link the site from Instagram.** The bio link is the site's first and strongest source of traffic.
