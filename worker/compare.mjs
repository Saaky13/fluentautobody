/* Repaints the same photos with every model and writes a side-by-side page.
   Run it from the site folder:  node worker/compare.mjs
   It asks for the fal.ai key, keeps it in memory only, and never prints it. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { MODELS, buildPrompt } from "./src/paint.js";

const DIR = new URL("../_test/", import.meta.url);
const JOBS = [
  { photo: "black.jpg",  paint: { name: "Fluent Green", hex: "#34a65f", finish: "metallic" } },
  { photo: "silver.jpg", paint: { name: "Nardo Grey", hex: "#8b8e90", finish: "gloss" } },
  { photo: "blue.jpg",   paint: { name: "Black", hex: "#141516", finish: "matte" } }
];
const only = process.argv.slice(2);
const names = Object.keys(MODELS).filter(function (n) { return !only.length || only.includes(n); });
const base = process.env.FAL_URL || "https://fal.run";

function askKey() {
  if (process.env.FAL_KEY) return Promise.resolve(process.env.FAL_KEY);
  if (!process.stdin.isTTY) { console.error("Run this in a terminal so it can ask for the key."); process.exit(1); }
  process.stdout.write("Paste your fal.ai key (it stays hidden), then press Return: ");
  return new Promise(function (ok) {
    let s = "";
    process.stdin.setRawMode(true); process.stdin.setEncoding("utf8"); process.stdin.resume();
    process.stdin.on("data", function on(ch) {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", on); process.stdout.write("\n"); return ok(s.trim()); }
        if (c === "\u0003") { process.stdin.setRawMode(false); process.exit(1); }
        if (c === "\u007f") s = s.slice(0, -1); else if (c >= " ") s += c;
      }
    });
  });
}

const key = await askKey();
if (!key) { console.error("No key given."); process.exit(1); }
mkdirSync(new URL("compare/", DIR), { recursive: true });

async function run(name, job) {
  const m = MODELS[name], t0 = Date.now(), out = { model: name, photo: job.photo };
  try {
    const img = "data:image/jpeg;base64," + readFileSync(new URL(job.photo, DIR)).toString("base64");
    const r = await fetch(base + "/" + m.id, { method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" },
      body: JSON.stringify(m.input(img, buildPrompt(job.paint))), signal: AbortSignal.timeout(240000) });
    const body = await r.text();
    if (!r.ok) throw new Error(r.status + " " + body.slice(0, 160));
    const url = JSON.parse(body).images[0].url, pic = Buffer.from(await (await fetch(url)).arrayBuffer());
    out.file = job.photo.replace(".jpg", "") + "_" + name + (pic[0] === 0xff ? ".jpg" : pic[0] === 0x89 ? ".png" : ".webp");
    writeFileSync(new URL("compare/" + out.file, DIR), pic);
  } catch (e) { out.error = String(e.message || e).replaceAll(key, "[key]"); }
  out.seconds = Math.round((Date.now() - t0) / 100) / 10;
  console.log((out.error ? "FAILED " : "ok     ") + name.padEnd(16) + job.photo.padEnd(12) + out.seconds + "s" + (out.error ? "  " + out.error : ""));
  return out;
}

console.log("Repainting " + JOBS.length + " photos with " + names.length + " models…");
const results = (await Promise.all(names.map(async function (n) {
  const rows = [];
  for (const j of JOBS) rows.push(await run(n, j));
  return rows;
}))).flat();
writeFileSync(new URL("compare/results.json", DIR), JSON.stringify(results, null, 1));

const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
writeFileSync(new URL("compare/index.html", DIR), "<!doctype html><meta charset=utf-8><title>Repaint comparison</title><style>body{margin:24px;background:#131715;color:#f1f0ea;font:15px/1.4 system-ui}" +
  "h2{margin:32px 0 12px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px}figure{margin:0}img{width:100%;display:block;border-radius:4px}figcaption{padding:6px 0}</style><h1>Repaint comparison</h1>" +
  JOBS.map(function (j) {
    return "<h2>" + esc(j.paint.name + ", " + j.paint.finish) + "</h2><div class=g><figure><img src='../" + j.photo + "'><figcaption>Original</figcaption></figure>" +
      results.filter(function (r) { return r.photo === j.photo; }).map(function (r) {
        const m = MODELS[r.model];
        return "<figure>" + (r.file ? "<img src='" + r.file + "'>" : "<p>" + esc(r.error) + "</p>") + "<figcaption>" + esc(m.label) + " · " + r.seconds + "s · " + (m.cost ? "$" + m.cost.toFixed(3) : "billed by tokens") + "</figcaption></figure>";
      }).join("") + "</div>";
  }).join(""));
console.log("Done. " + results.filter(function (r) { return r.file; }).length + " of " + results.length + " pictures made.");
