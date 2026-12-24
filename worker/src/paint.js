/* What we ask the image models for. Shared by the live worker (index.js) and
   the side-by-side comparison (compare.mjs), so both test the same thing. */

/* Models know "emerald green" better than "#34a65f", so each paint gets words. */
const PAINTS = {
  "Fluent Green": "bright emerald green",
  "Championship White": "warm solid off-white",
  "Bayside Blue": "vivid royal blue",
  "Soul Red Crystal": "deep candy red",
  "Phoenix Yellow": "bright pure yellow",
  "Midnight Purple": "very dark violet purple",
  "Nardo Grey": "solid flat-toned medium grey, like primer grey",
  "Black": "deep jet black"
};

const FINISH = {
  gloss: "a solid, non-metallic color under a high-gloss clear coat, with crisp reflections",
  metallic: "a metallic finish with fine sparkling flake under a glossy clear coat",
  matte: "a flat matte finish with no gloss at all, only soft and diffuse highlights"
};

/* A plain-English name for any custom hex color. */
export function colorWords(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d < .06 || s < .1) return l > .9 ? "white" : l > .65 ? "light grey" : l > .35 ? "medium grey" : l > .12 ? "dark grey" : "black";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h >= 14 && h < 45 && l < .36) return (l < .2 ? "dark " : "") + "brown";
  if ((h < 14 || h >= 346) && l > .72) return "light pink";
  if (h >= 320 && l < .36) return "dark burgundy red";
  if (h >= 60 && h < 100 && l < .4) return "olive green";
  const names = [[14, "red"], [40, "orange"], [52, "golden yellow"], [68, "yellow"], [90, "lime green"], [150, "green"],
                 [178, "teal green"], [200, "cyan blue"], [225, "azure blue"], [255, "blue"], [285, "violet purple"], [320, "magenta"], [346, "pink"], [361, "red"]];
  const name = names.find(function (x) { return h < x[0]; })[1];
  const tone = l < .2 ? "very dark " : l < .36 ? "dark " : l > .8 ? "pale " : l > .66 ? "light " : "";
  return tone + (s < .35 ? "muted " : s > .8 && l > .4 && l < .66 ? "vivid " : "") + name;
}

export function buildPrompt(paint) {
  const words = Object.hasOwn(PAINTS, paint.name) ? PAINTS[paint.name] : colorWords(paint.hex);
  return "Repaint this car in " + words + " automotive paint (hex " + paint.hex + "), " + FINISH[paint.finish] + ". " +
    "Change only the painted body panels of the main car, all of them in the same color. Keep the windows, wheels, tires, lights, grille, " +
    "badges, license plate, reflections, shadows, any other vehicles, the background and the camera angle exactly as they are. Photorealistic.";
}

/* Returns { hex, finish, name } or null. Nothing else from the visitor reaches the model. */
export function readPaint(q) {
  if (!q || !/^#[0-9a-f]{6}$/i.test(q.hex || "") || !Object.hasOwn(FINISH, q.finish || "")) return null;
  return { hex: q.hex.toLowerCase(), finish: q.finish, name: String(q.name || "") };
}

/* `cost` is US dollars for one picture of about one megapixel, from each
   model's page on fal.ai, checked 2026-12-23. null = billed by tokens. */
const many = function (extra) { return function (img, prompt) { return Object.assign({ prompt: prompt, image_urls: [img], sync_mode: true }, extra); }; };
export const MODELS = {
  "flux-kontext":    { id: "fal-ai/flux-pro/kontext", label: "FLUX.1 Kontext pro", cost: .04,
                       input: function (img, prompt) { return { prompt: prompt, image_url: img, sync_mode: true, output_format: "jpeg" }; } },
  "flux-2":          { id: "fal-ai/flux-2-pro/edit", label: "FLUX.2 pro", cost: .045, input: many({ output_format: "jpeg" }) },
  "qwen":            { id: "fal-ai/qwen-image-edit-2511", label: "Qwen Image Edit 2511", cost: .03, input: many({}) },
  "seedream":        { id: "fal-ai/bytedance/seedream/v5/lite/edit", label: "Seedream 5 Lite", cost: .035, input: many({}) },
  "nano-banana-2":   { id: "fal-ai/nano-banana-2/edit", label: "Nano Banana 2 (Google)", cost: .08, input: many({ resolution: "1K" }) },
  "nano-banana-pro": { id: "fal-ai/nano-banana-pro/edit", label: "Nano Banana Pro (Google)", cost: .15, input: many({ resolution: "1K" }) },
  "gpt-image":       { id: "openai/gpt-image-2.5/flare/edit", label: "GPT Image 2.5 Flare (OpenAI)", cost: null, input: many({ quality: "medium" }) }
};
