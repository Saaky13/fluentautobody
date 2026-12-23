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
- `assets/js/estimate.js` is the estimate builder, `hero.js` the paint preview, `app.js` the reels and tracker, `admin.js` the console.
- `assets/css/site.css` holds the design system; `admin.css` adds the console.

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
