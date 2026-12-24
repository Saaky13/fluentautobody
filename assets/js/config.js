/* ============================================================================
   CONFIG — every fact, price and piece of repeatable content lives here.
   ----------------------------------------------------------------------------
   CONFIRMED  = taken from the shop's Instagram bio or current website.
   PLACEHOLDER = a sensible guess that the shop must confirm before the site
                 is promoted. Search this file for "PLACEHOLDER".
   ========================================================================== */

var SHOP = {
  name: "Fluent Auto Body",
  owner: "Andrew",
  city: "San Jose, CA",                       // CONFIRMED (Instagram bio)
  email: "andrew@fluentautobody.com",         // CONFIRMED (current website)
  instagram: "fluent_autobody",               // CONFIRMED
  followers: "23.5K",                         // CONFIRMED as of Dec 2026
  responseTime: "1–2 business days",          // CONFIRMED (current website)
  basePrice: 2600,                            // CONFIRMED "starting price for most resprays"

  /* Where estimate requests are delivered.
     Leave empty and the site hands the request to the customer's email app or
     Instagram DM. Paste a form-service URL (Formspree, Basin, Getform…) and
     requests — photos included — post straight to the shop's inbox instead. */
  formEndpoint: ""
};

/* ---- job types: the same three choices as the current estimate form ------ */
var JOBS = {
  "full": {
    label: "Full car, no disassembly",
    short: "Full respray",
    base: 2600                                // CONFIRMED starting price
  },
  "full-dis": {
    label: "Full car, with disassembly",
    short: "Full respray + disassembly",
    base: 3500                                // PLACEHOLDER
  },
  "parts": {
    label: "Part or parts",
    short: "Parts",
    base: 0
  }
};

/* ---- add-ons (all PLACEHOLDER amounts) ----------------------------------- */
var PRICING = {
  large:  500,   // SUV, truck or van instead of a car
  lips:   150,   // bumper lips, spoiler or side skirts on a no-disassembly job
  polish: 400,   // cut and polish after paint, full car
  jambs:  600,   // door jambs painted
  polishParts: 100
};

/* ---- single parts (all PLACEHOLDER amounts) ------------------------------ */
var PARTS = [
  { key: "front-bumper", label: "Front bumper", price: 450 },
  { key: "rear-bumper",  label: "Rear bumper",  price: 450 },
  { key: "hood",         label: "Hood",         price: 500 },
  { key: "fender",       label: "Fender",       price: 350 },
  { key: "door",         label: "Door",         price: 400 },
  { key: "trunk",        label: "Trunk / hatch", price: 400 },
  { key: "roof",         label: "Roof",         price: 450 },
  { key: "mirrors",      label: "Mirrors",      price: 150 },
  { key: "spoiler",      label: "Spoiler / wing", price: 200 },
  { key: "skirts",       label: "Side skirts",  price: 300 },
  { key: "other",        label: "Something else", price: 0 }
];

/* ---- colors for the hero car and the paint-code quick picks --------------
   Real factory paint codes. Hex values are screen approximations only. */
var PAINTS = [
  { name: "Fluent Green",       code: "CUSTOM", make: "House mix", hex: "#34a65f", finish: "metallic" },
  { name: "Championship White", code: "NH-0",   make: "Honda",     hex: "#f1f0ea", finish: "gloss" },
  { name: "Bayside Blue",       code: "TV2",    make: "Nissan",    hex: "#1d4fc4", finish: "metallic" },
  { name: "Soul Red Crystal",   code: "46V",    make: "Mazda",     hex: "#a3101f", finish: "metallic" },
  { name: "Phoenix Yellow",     code: "Y-56",   make: "Honda",     hex: "#f0d01c", finish: "gloss" },
  { name: "Midnight Purple",    code: "LP2",    make: "Nissan",    hex: "#3a2352", finish: "metallic" },
  { name: "Nardo Grey",         code: "LY7C",   make: "Audi",      hex: "#8b8e90", finish: "gloss" },
  { name: "Black",              code: "202",    make: "Toyota",    hex: "#141516", finish: "gloss" }
];

/* ---- "see your car in its next color" -------------------------------------
   Address of the paint worker (see /worker and README), ending in /paint.
   While this is empty the section stays hidden on the live site. */
var PAINT_API = "";

/* ---- finishes for the 3D booth: how rough, how metallic, how much clear ---
   depth darkens the color a little so solid paint does not wash out under the lights. */
var FINISHES = {
  gloss:    { label: "Gloss",    rough: 0.42, metal: 0.0,  coat: 1.0, depth: 0.5 },
  metallic: { label: "Metallic", rough: 0.38, metal: 0.7,  coat: 1.0 },
  matte:    { label: "Matte",    rough: 0.74, metal: 0.12, coat: 0.0, depth: 0.42 }
};

/* ---- Instagram reels shown in "the work" section ------------------------- */
var REELS = ["DekBVV6hXCm", "DfKrdvJh9Wz", "DhRphJjuLOh"];

/* ---- paint-job stages shown in the tracker and the shop console ---------- */
var STAGES = [
  { key: "booked",  label: "Booked",          blurb: "Estimate approved and a drop-off date is set." },
  { key: "dropoff", label: "Dropped off",     blurb: "Your car is at the shop and checked in." },
  { key: "prep",    label: "Prep & bodywork", blurb: "Sanding, dent work, primer and masking." },
  { key: "paint",   label: "Paint",           blurb: "Color and clear are going on." },
  { key: "finish",  label: "Cure & finish",   blurb: "Paint is curing. Polish and reassembly follow." },
  { key: "ready",   label: "Ready",           blurb: "Finished and ready for pickup." }
];
