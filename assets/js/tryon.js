/* ============================================================================
   TRYON — "see your car in its next color". The visitor adds a photo and picks
   a color and finish; an AI image model repaints the car in the photo.

   The picture is made by the small server in /worker, which holds the API key.
   Every new color costs a few cents, so nothing is sent until the visitor
   presses the button, and a color they already made is shown again for free.
   Until PAINT_API is set in config.js the whole section stays hidden.
   ========================================================================== */

var TryOn = (function () {
  var $ = UI.$, $$ = UI.$$;
  var root = $("#ty");
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = PAINT_API || (local ? "http://localhost:8787/paint" : "");
  if (!root || !API) return {};
  $("#tryon").hidden = false;

  var stage = $("#ty-stage"), view = $("#ty-view"), before = $("#ty-before"), after = $("#ty-after");
  var fileIn = $("#ty-file"), busyText = $("#ty-busy-text"), coatsEl = $("#ty-coats");
  var splitEl = $("#ty-split"), splitBtn = $("button", splitEl);
  var swHost = $("#ty-swatches"), finHost = $("#ty-finishes"), anyIn;
  var goBtn = $("#ty-go"), useBtn = $("#ty-use"), saveBtn = $("#ty-save"), newBtn = $("#ty-new");
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var SEND_MAX = 1280;                // longest side of the photo we send
  var P = null;                       // { url, w, h, coats: [{ key, paint, fin, src }] }
  var cur = PAINTS[0], fin = cur.finish || "gloss";
  var shown = null, working = false, turn = 0, split = 0, raf = 0;

  var SAY = {
    limit:  "That’s the limit for today. Come back tomorrow, or send us the photo with an estimate.",
    busy:   "The photo painter is full for today. Send us the photo with an estimate and we’ll take it from there.",
    photo:  "We couldn’t use that photo. Try a different one.",
    failed: "The paint didn’t take. Try again in a moment."
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function keyOf(p, f) { return p.name + "|" + p.hex + "|" + f; }
  function coatNow() {
    var k = keyOf(cur, fin);
    return P && P.coats.filter(function (c) { return c.key === k; })[0] || null;
  }

  /* ---- picker ---------------------------------------------------------- */
  swHost.innerHTML = PAINTS.map(function (p) {
    return '<button class="swatch" type="button" style="--c:' + p.hex + '" data-name="' + UI.esc(p.name) +
           '" aria-pressed="false" aria-label="' + UI.esc(p.name + ", " + p.make + " " + p.code) + '" title="' + UI.esc(p.name) + '"></button>';
  }).join("") +
    '<label class="swatch swatch-any" data-name="Custom color" aria-pressed="false" title="Any color you want">' +
    '<input type="color" id="ty-any" value="#ff5a1f" aria-label="Pick any color"></label>';
  anyIn = $("#ty-any");

  finHost.innerHTML = Object.keys(FINISHES).map(function (k) {
    return '<button type="button" data-finish="' + k + '" aria-pressed="false">' + FINISHES[k].label + "</button>";
  }).join("");

  function choose(p, f) {
    cur = p; fin = f;
    var c = coatNow();
    if (c && c !== shown && !working) show(c);
    render();
  }
  swHost.addEventListener("click", function (e) {
    var b = e.target.closest("button.swatch");
    if (!b) return;
    var p = PAINTS.filter(function (x) { return x.name === b.dataset.name; })[0];
    choose(p, p.finish || "gloss");
  });
  anyIn.addEventListener("change", function () {
    anyIn.parentNode.style.setProperty("--c", anyIn.value);
    choose({ name: "Custom color", code: anyIn.value.toUpperCase(), make: "Your mix", hex: anyIn.value }, fin);
  });
  finHost.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) choose(cur, b.dataset.finish);
  });

  function render() {
    var c = coatNow(), ready = !!c && c === shown;
    root.dataset.state = !P ? "empty" : working ? "busy" : shown ? "done" : "photo";
    $("#ty-name").textContent = cur.name;
    $("#ty-code").textContent = cur.make + " · " + cur.code + " · " + FINISHES[fin].label;
    $$(".swatch", swHost).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.name === cur.name ? "true" : "false"); });
    $$("button", finHost).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.finish === fin ? "true" : "false"); });
    goBtn.hidden = ready;
    goBtn.disabled = !P || working;
    goBtn.textContent = working ? "Painting…" : shown ? "Paint it this color" : "Paint my car";
    useBtn.hidden = !ready;
    saveBtn.hidden = !ready;
    newBtn.hidden = !P || working;
    coatsEl.hidden = !P || !P.coats.length;
    $$("button", coatsEl).forEach(function (b, i) { b.setAttribute("aria-pressed", P && P.coats[i] === shown ? "true" : "false"); });
  }

  /* ---- the photo ------------------------------------------------------- */
  function open(file) {
    var url = URL.createObjectURL(file), im = new Image();
    return new Promise(function (ok, no) {
      im.onload = ok; im.onerror = function () { no(new Error("photo")); };
      im.src = url;
    }).then(function () {
      var k = Math.min(1, SEND_MAX / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      if (!c.width || !c.height) throw new Error("photo");
      var g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(im, 0, 0, c.width, c.height);
      return { url: c.toDataURL("image/jpeg", .9), w: c.width, h: c.height, coats: [], sent: {} };
    }).finally(function () { URL.revokeObjectURL(url); });
  }

  function load(file) {
    if (!file || working) return Promise.resolve();
    return open(file).then(function (p) {
      turn++;
      P = p; shown = null;
      before.src = p.url;
      after.removeAttribute("src");
      coatsEl.innerHTML = "";
      setSplit(0); render(); fit();
    }).catch(function () { UI.toast("We couldn’t open that photo. Try a JPG or PNG."); });
  }

  function fit() {
    if (!P) return;
    var maxH = clamp(window.innerHeight * .74, 260, 680), w = Math.min(view.clientWidth, maxH * P.w / P.h);
    stage.style.width = Math.round(w) + "px";
    stage.style.aspectRatio = P.w + " / " + P.h;
  }
  window.addEventListener("resize", fit);

  fileIn.addEventListener("change", function () {
    var f = fileIn.files && fileIn.files[0];
    fileIn.value = "";
    if (f) load(f);
  });
  root.addEventListener("dragover", function (e) { e.preventDefault(); root.classList.add("ty-over"); });
  root.addEventListener("dragleave", function () { root.classList.remove("ty-over"); });
  root.addEventListener("drop", function (e) {
    e.preventDefault(); root.classList.remove("ty-over");
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && /^image\//.test(f.type)) load(f);
  });

  /* ---- painting -------------------------------------------------------- */
  function ask(p, f) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, 130000);
    return fetch(API, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: stop ? stop.signal : undefined,
      body: JSON.stringify({ image: P.url, hex: p.hex, finish: f, name: p.name })
    }).then(function (r) {
      return r.json().then(function (d) {
        var src = r.ok && d.images && d.images[0] && d.images[0].url;
        if (src && d.has_nsfw_concepts && d.has_nsfw_concepts[0]) throw new Error("photo");
        if (!src || !/^(data:image\/|https:)/.test(src)) throw new Error(d.error || "failed");
        return src;
      });
    }).then(function (src) {
      return new Promise(function (ok, no) {
        var im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = function () { ok(src); }; im.onerror = function () { no(new Error("failed")); };
        im.src = src;
      });
    }).finally(function () { clearTimeout(timer); });
  }

  function paint() {
    if (!P || working || coatNow()) return Promise.resolve();
    var p = cur, f = fin, mine = turn;
    working = true;
    root.style.setProperty("--coat", p.hex);
    busyText.textContent = "Painting your car. This can take up to a minute.";
    render();
    return ask(p, f).then(function (src) {
      working = false;
      if (mine !== turn) return render();
      var c = { key: keyOf(p, f), paint: p, fin: f, src: src };
      P.coats.push(c);
      var b = document.createElement("button"), im = document.createElement("img");
      b.type = "button"; im.src = src; im.alt = p.name + ", " + FINISHES[f].label.toLowerCase();
      b.appendChild(im);
      b.addEventListener("click", function () { if (!working) { cur = p; fin = f; show(c); render(); } });
      coatsEl.appendChild(b);
      cur = p; fin = f;
      show(c); render();
    }).catch(function (err) {
      working = false;
      render();
      UI.toast(SAY[err && err.message] || SAY.failed);
    });
  }
  goBtn.addEventListener("click", paint);

  /* Put a finished picture on screen, uncovering it from left to right. */
  function show(c) {
    shown = c;
    after.src = c.src;
    after.alt = "Your car in " + c.paint.name + ", " + FINISHES[c.fin].label.toLowerCase() + " finish";
    cancelAnimationFrame(raf);
    setSplit(0);
    if (still) return;
    var t0 = 0;
    after.style.clipPath = "inset(0 100% 0 0)";
    raf = requestAnimationFrame(function tick(now) {
      t0 = t0 || now;
      var e = clamp((now - t0) / 900, 0, 1), k = 1 - Math.pow(1 - e, 3);
      after.style.clipPath = "inset(0 " + (100 - k * 100) + "% 0 0)";
      if (e < 1) raf = requestAnimationFrame(tick); else setSplit(split);
    });
  }

  /* ---- before / after -------------------------------------------------- */
  function setSplit(v) {
    split = clamp(v, 0, 1);
    splitEl.style.left = (split * 100) + "%";
    splitEl.classList.toggle("open", split > .04);
    splitBtn.setAttribute("aria-valuenow", Math.round(split * 100));
    after.style.clipPath = "inset(0 0 0 " + (split * 100) + "%)";
  }
  var dragging = false;
  splitBtn.addEventListener("pointerdown", function (e) {
    dragging = true;
    cancelAnimationFrame(raf);
    try { splitBtn.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    e.preventDefault();
  });
  splitBtn.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    var r = stage.getBoundingClientRect();
    setSplit((e.clientX - r.left) / r.width);
  });
  ["pointerup", "pointercancel"].forEach(function (t) { splitBtn.addEventListener(t, function () { dragging = false; }); });
  splitBtn.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { setSplit(split + .05); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setSplit(split - .05); e.preventDefault(); }
  });

  /* ---- taking the result away ------------------------------------------ */
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  /* The finished picture as a file, with a strip of tape naming shop and color. */
  function snapshot() {
    var c = document.createElement("canvas"), g = c.getContext("2d"), name = shown.paint.name;
    c.width = after.naturalWidth; c.height = Math.round(c.width * P.h / P.w);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(after, 0, 0, c.width, c.height);
    var u = Math.max(12, Math.round(c.width / 62)), text = (SHOP.name + " · " + name + " · AI preview").toUpperCase();
    g.font = "700 " + u + "px 'JetBrains Mono', ui-monospace, monospace";
    var tw = g.measureText(text).width, pad = u * .9, by = c.height - u * 3.1;
    g.fillStyle = "#ecd35c"; g.fillRect(u, by, tw + pad * 2, u * 2.1);
    g.fillStyle = "#0b0d0c"; g.textBaseline = "middle"; g.fillText(text, u + pad, by + u * 1.1);
    return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", .9); }).then(function (b) {
      return b && new File([b], "my-car-in-" + slug(name) + ".jpg", { type: "image/jpeg" });
    });
  }

  useBtn.addEventListener("click", function () {
    var c = shown, p = P;
    if (!c) return;
    Estimate.setPaint(c.paint, FINISHES[c.fin].label.toLowerCase());
    $("#estimate").scrollIntoView();
    var jobs = [];
    if (!p.sent.photo) jobs.push(fetch(p.url).then(function (r) { return r.blob(); }).then(function (b) { return new File([b], "my-car.jpg", { type: "image/jpeg" }); }));
    if (!p.sent[c.key]) jobs.push(snapshot());
    p.sent.photo = p.sent[c.key] = true;
    Promise.all(jobs).then(function (files) { Estimate.addPhotos(files.filter(Boolean)); });
  });

  saveBtn.addEventListener("click", function () {
    if (!shown) return;
    snapshot().then(function (file) {
      if (!file) return;
      var touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function () { /* closed the sheet */ });
        return;
      }
      var a = document.createElement("a"), url = URL.createObjectURL(file);
      a.href = url; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  });

  render();
  return { load: load, paint: paint, state: function () { return P; } };
})();
