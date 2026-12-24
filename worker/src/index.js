/* ============================================================================
   PAINT WORKER — sits between the website and the AI image service.

   The website is static, so it cannot keep an API key secret. This small
   Cloudflare Worker holds the key, checks the request, writes the prompt itself
   (visitors can only choose a color and a finish) and stops at a daily limit so
   nobody can run up the bill. It does not store photos.

   POST /paint   { image: "data:image/jpeg;base64,…", hex, finish, name }
   200           the image service's reply; the picture is images[0].url
   4xx / 5xx     { error: "limit" | "busy" | "photo" | "paint" | "origin" | "failed" }
   ========================================================================== */
import { DurableObject } from "cloudflare:workers";
import { MODELS, buildPrompt, readPaint } from "./paint.js";

const MAX_BODY = 4 * 1024 * 1024;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const ok = env.ORIGINS.split(",").map(function (s) { return s.trim(); }).includes(origin);
    const cors = ok ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "POST",
                        "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } : { "Vary": "Origin" };
    const fail = function (status, error) { return Response.json({ error: error }, { status: status, headers: cors }); };

    if (new URL(req.url).pathname !== "/paint") return fail(404, "failed");
    if (!ok) return fail(403, "origin");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return fail(405, "failed");
    if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return fail(413, "photo");

    let q;
    try {
      const text = await req.text();
      if (text.length > MAX_BODY) return fail(413, "photo");
      q = JSON.parse(text);
    } catch (e) { return fail(400, "failed"); }
    const paint = readPaint(q);
    if (!paint) return fail(400, "paint");
    if (typeof q.image !== "string" || !q.image.startsWith("data:image/jpeg;base64,/9j/")) return fail(400, "photo");

    const model = MODELS[env.MODEL];
    if (!model || !env.FAL_KEY) return fail(500, "failed");

    /* count it before spending anything, and give it back if the paint job fails */
    const day = new Date().toISOString().slice(0, 10);
    const who = await hash(day + "|" + (req.headers.get("CF-Connecting-IP") || "local"));
    const meter = env.METER.get(env.METER.idFromName("meter"));
    const room = await meter.take(day, who, Number(env.PER_VISITOR), Number(env.PER_DAY));
    if (room !== "ok") return fail(429, room);

    let res;
    try {
      res = await fetch((env.FAL_URL || "https://fal.run") + "/" + model.id, {
        method: "POST",
        headers: { "Authorization": "Key " + env.FAL_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(model.input(q.image, buildPrompt(paint))),
        signal: AbortSignal.timeout(120000)
      });
    } catch (e) { res = null; }
    if (!res || !res.ok) {
      console.log("image service said", res ? res.status : "nothing");
      if (res && res.body) await res.body.cancel();
      await meter.giveBack(day, who);
      return fail(502, "failed");
    }
    return new Response(res.body, { headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, cors) });
  }
};

/* One counter for the whole site: pictures today, in total and per visitor.
   Visitors are kept as a hash that changes daily, never as an address. */
export class Meter extends DurableObject {
  async take(day, who, perVisitor, perDay) {
    if (await this.ctx.storage.get("day") !== day) { await this.ctx.storage.deleteAll(); await this.ctx.storage.put("day", day); }
    const all = await this.ctx.storage.get("all") || 0, mine = await this.ctx.storage.get("v:" + who) || 0;
    if (mine >= perVisitor) return "limit";
    if (all >= perDay) return "busy";
    await this.ctx.storage.put({ all: all + 1, ["v:" + who]: mine + 1 });
    return "ok";
  }
  async giveBack(day, who) {
    if (await this.ctx.storage.get("day") !== day) return;
    const all = await this.ctx.storage.get("all") || 0, mine = await this.ctx.storage.get("v:" + who) || 0;
    await this.ctx.storage.put({ all: Math.max(0, all - 1), ["v:" + who]: Math.max(0, mine - 1) });
  }
}

async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d).slice(0, 12), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
}
