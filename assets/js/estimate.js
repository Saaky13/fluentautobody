/* ============================================================================
   ESTIMATE — the builder form, the live work-order ticket, and delivery.
   ----------------------------------------------------------------------------
   Delivery: a static site cannot receive form posts or photo uploads on its
   own. If SHOP.formEndpoint is set, the request (photos included) is POSTed
   there. Otherwise the customer sends the finished work order by email,
   Instagram DM, or their phone's share sheet. Either way a copy is written to
   Store so it shows up in the shop console on this browser.
   ========================================================================== */

var Estimate = (function () {
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, money = UI.money;
  var form = $("#est-form");
  if (!form) return {};

  var MAX_PHOTOS = 8;
  var photos = [];                 // [{ file, thumb }]
  var done = $("#est-done");

  /* ---- build the config-driven controls -------------------------------- */
  $("#part-chips").innerHTML = PARTS.map(function (p) {
    return '<label class="chip"><input type="checkbox" name="parts" value="' + p.key + '"><span>' + esc(p.label) + "</span></label>";
  }).join("");

  var QUICK = PAINTS.slice(0, 6).map(function (p) {
    return { text: paintText(p), hex: p.hex, code: p.code };
  }).concat([{ text: "Same as current color" }, { text: "Not sure yet" }]);

  $("#paint-picks").innerHTML = QUICK.map(function (q) {
    return '<button type="button" class="paint-pick" aria-pressed="false" data-text="' + esc(q.text) + '">' +
      (q.hex ? '<i style="--c:' + q.hex + '"></i>' : "") + esc(q.text.split(" · ")[0]) +
      (q.code ? ' <span class="mono">' + esc(q.code) + "</span>" : "") + "</button>";
  }).join("");

  function paintText(p) { return p.code === "CUSTOM" ? p.name + " (custom)" : p.name + " · " + p.code; }
  function paintHex(text) {
    for (var i = 0; i < PAINTS.length; i++) if (text.indexOf(paintText(PAINTS[i])) === 0) return PAINTS[i].hex;
    return null;
  }

  /* ---- state ------------------------------------------------------------ */
  function val(name) { var el = form.elements[name]; return el ? String(el.value || "").trim() : ""; }

  function read() {
    return {
      job: val("job"), size: val("size") || "car",
      lips: val("lips"), polish: val("polish"), jambs: val("jambs"),
      parts: $$("input[name=parts]:checked", form).map(function (i) { return i.value; }),
      vehicle: val("vehicle"), paint: val("paint"),
      name: val("name"), phone: val("phone"), email: val("email"), comments: val("comments")
    };
  }

  function quote(s) {
    var lines = [];
    var job = JOBS[s.job];
    if (!job) return { lines: lines, total: null };

    if (s.job === "parts") {
      s.parts.forEach(function (key) {
        var p = PARTS.filter(function (x) { return x.key === key; })[0];
        lines.push({ label: p.label, amount: p.price });
      });
      if (s.polish === "yes" && s.parts.length) lines.push({ label: "Polish", amount: PRICING.polishParts });
    } else {
      lines.push({ label: job.short, amount: job.base });
      if (s.size === "large") lines.push({ label: "SUV, truck or van", amount: PRICING.large });
      if (s.job === "full" && s.lips === "yes") lines.push({ label: "Lips, spoiler, skirts", amount: PRICING.lips });
      if (s.polish === "yes") lines.push({ label: "Cut and polish", amount: PRICING.polish });
      if (s.jambs === "yes") lines.push({ label: "Door jambs", amount: PRICING.jambs });
    }
    var total = lines.reduce(function (sum, l) { return sum + l.amount; }, 0);
    return { lines: lines, total: total };
  }

  /* ---- ticket ----------------------------------------------------------- */
  function render() {
    var s = read();
    var q = quote(s);

    $("#q-details").hidden = !s.job;
    $$("[data-show]", form).forEach(function (row) {
      row.hidden = row.dataset.show.split(" ").indexOf(s.job) === -1;
    });
    $$(".paint-pick", form).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.text === s.paint ? "true" : "false");
    });

    var out = "";
    if (!s.job) {
      out = '<p class="ticket-empty">Pick a job to start your work order.</p>';
    } else {
      out += '<div class="t-meta"><span>Job</span><b>' + esc(JOBS[s.job].label) + "</b></div>";
      if (s.vehicle) out += '<div class="t-meta"><span>Vehicle</span><b>' + esc(s.vehicle) + "</b></div>";
      if (s.paint) {
        var hex = paintHex(s.paint);
        out += '<div class="t-meta"><span>Paint</span><b>' + (hex ? '<i style="background:' + hex + '"></i>' : "") + esc(s.paint) + "</b></div>";
      }
      if (photos.length) out += '<div class="t-meta"><span>Photos</span><b>' + photos.length + "</b></div>";
      out += '<hr class="t-rule">';
      if (!q.lines.length) out += '<p class="ticket-empty">Pick the parts you need painted.</p>';
      q.lines.forEach(function (l, i) {
        var amt = l.amount ? (i === 0 || s.job === "parts" ? money(l.amount) : "+ " + money(l.amount)) : "quoted";
        out += '<div class="t-line"><span>' + esc(l.label) + "</span><span>" + amt + "</span></div>";
      });
    }
    $("#ticket-lines").innerHTML = out;

    var label = "Most resprays start at", figure = money(SHOP.basePrice);
    if (s.job) {
      label = "Ballpark from";
      figure = q.total ? money(q.total) : "Quoted";
    }
    $("#ticket-total-label").textContent = label;
    $("#ticket-total").textContent = figure;
    return { state: s, quote: q };
  }

  form.addEventListener("input", function () { render(); });
  form.addEventListener("change", function () { clearErrors(); render(); });

  $("#paint-picks").addEventListener("click", function (e) {
    var b = e.target.closest(".paint-pick");
    if (!b) return;
    form.elements.paint.value = b.dataset.text;
    clearErrors();
    render();
  });

  /* ---- photos ----------------------------------------------------------- */
  function thumbnail(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 320, scale = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", .7));
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  function renderThumbs() {
    $("#thumbs").innerHTML = photos.map(function (p, i) {
      return '<div class="thumb"><img src="' + p.thumb + '" alt="Photo ' + (i + 1) + '"><button type="button" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></div>';
    }).join("");
    render();
  }

  function addPhotos(picked) {
    var room = MAX_PHOTOS - photos.length;
    if (picked.length > room) UI.toast("Up to " + MAX_PHOTOS + " photos. The first " + MAX_PHOTOS + " were kept.");
    return Promise.all(picked.slice(0, Math.max(0, room)).map(function (file) {
      return thumbnail(file).then(function (thumb) { return thumb ? { file: file, thumb: thumb } : null; });
    })).then(function (added) {
      photos = photos.concat(added.filter(Boolean));
      renderThumbs();
    });
  }

  $("#photo-input").addEventListener("change", function (e) {
    var picked = Array.prototype.slice.call(e.target.files || []).filter(function (f) { return /^image\//.test(f.type); });
    e.target.value = "";
    addPhotos(picked);
  });

  $("#thumbs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm]");
    if (!b) return;
    photos.splice(Number(b.dataset.rm), 1);
    renderThumbs();
  });

  /* ---- validation ------------------------------------------------------- */
  function clearErrors() { $$(".err", form).forEach(function (e) { e.hidden = true; }); }

  function validate(s) {
    var bad = [];
    if (!s.job) bad.push(["job", form.elements.job[0]]);
    if (s.job === "parts" && !s.parts.length) bad.push(["parts", $("input[name=parts]", form)]);
    if (!s.paint) bad.push(["paint", form.elements.paint]);
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email);
    if (!s.name || !s.phone || !emailOk) {
      bad.push(["contact", !s.name ? form.elements.name : !s.phone ? form.elements.phone : form.elements.email]);
    }
    clearErrors();
    bad.forEach(function (b) { $('[data-err="' + b[0] + '"]', form).hidden = false; });
    if (bad.length) { bad[0][1].focus(); bad[0][1].scrollIntoView({ block: "center" }); }
    return !bad.length;
  }

  /* ---- delivery --------------------------------------------------------- */
  function summary(lead) {
    var yn = function (v) { return v === "yes" ? "Yes" : v === "no" ? "No" : "Not answered"; };
    var rows = [
      "Paint estimate request " + lead.ref,
      "",
      "Name: " + lead.name,
      "Phone: " + lead.phone,
      "Email: " + lead.email,
      "Vehicle: " + (lead.vehicle || "Not given"),
      "Job: " + lead.jobLabel + (lead.job !== "parts" && lead.size === "large" ? " (SUV, truck or van)" : "")
    ];
    if (lead.job === "parts") rows.push("Parts: " + lead.parts.join(", "));
    if (lead.job === "full") rows.push("Bumper lips, spoiler or side skirts: " + yn(lead.lips));
    rows.push("Polished: " + yn(lead.polish));
    if (lead.job !== "parts") rows.push("Door jambs painted: " + yn(lead.jambs));
    rows.push("Paint code: " + lead.paint);
    rows.push("Online ballpark: " + (lead.total ? "from " + money(lead.total) : "to be quoted"));
    if (lead.comments) rows.push("", "Notes: " + lead.comments);
    rows.push("", photos.length ? "Photos: " + photos.length + " (attached to this message)" : "Photos: none yet");
    return rows.join("\n");
  }

  function post(lead) {
    var fd = new FormData();
    fd.append("_subject", "Paint estimate request " + lead.ref + " · " + (lead.vehicle || lead.name));
    fd.append("summary", summary(lead));
    ["ref", "name", "phone", "email", "vehicle", "jobLabel", "paint", "comments"].forEach(function (k) { fd.append(k, lead[k] || ""); });
    photos.forEach(function (p, i) { fd.append("photo" + (i + 1), p.file, p.file.name); });
    return fetch(SHOP.formEndpoint, { method: "POST", body: fd, headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return true; });
  }

  function showDone(lead, sent) {
    var text = summary(lead);
    var mail = "mailto:" + SHOP.email + "?subject=" + encodeURIComponent("Paint estimate request " + lead.ref) + "&body=" + encodeURIComponent(text);
    var files = photos.map(function (p) { return p.file; });
    var canShareFiles = false;
    try { canShareFiles = !!(files.length && navigator.canShare && navigator.canShare({ files: files })); } catch (e) {}

    var html = '<span class="ref">' + esc(lead.ref) + "</span>";
    if (sent) {
      html += "<h3>Request sent.</h3><p>" + esc(SHOP.owner) + " has your work order and photos, and replies within " + esc(SHOP.responseTime) +
              " with an estimate and a date. Keep your reference code handy.</p>";
    } else {
      html += "<h3>Work order ready. Send it over.</h3>" +
        "<p>Send it to " + esc(SHOP.owner) + " with your photos attached and he replies within " + esc(SHOP.responseTime) + " with an estimate and a date.</p>" +
        '<div class="send-row">' +
          (canShareFiles ? '<button class="btn btn-primary" type="button" id="send-share">Share with photos</button>' : "") +
          '<a class="btn ' + (canShareFiles ? "btn-line" : "btn-primary") + '" href="' + mail + '">Email it to ' + esc(SHOP.owner) + "</a>" +
          '<a class="btn btn-line" id="send-dm" href="https://ig.me/m/' + esc(SHOP.instagram) + '" target="_blank" rel="noopener">Copy and open Instagram DM</a>' +
        "</div>" +
        '<p class="small">Email and DM open with your answers filled in. Add your photos before you hit send.</p>';
    }
    html += '<p style="margin-top:18px"><button class="link-btn" type="button" id="est-again">Start another estimate</button></p>';

    done.innerHTML = html;
    form.hidden = true;
    done.hidden = false;
    done.focus();
    done.scrollIntoView({ block: "center" });

    var share = $("#send-share", done);
    if (share) share.addEventListener("click", function () {
      navigator.share({ title: "Paint estimate request " + lead.ref, text: text, files: files }).catch(function () {});
    });
    var dm = $("#send-dm", done);
    if (dm) dm.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () {
        UI.toast("Work order copied. Paste it into the DM.");
      }, function () {});
    });
    $("#est-again", done).addEventListener("click", function () {
      form.reset(); photos = []; renderThumbs();
      done.hidden = true; form.hidden = false;
      $("#estimate").scrollIntoView();
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var r = render();
    var s = r.state;
    if (!validate(s)) return;

    var lead = Store.insert("leads", {
      ref: Store.code(), status: "new",
      name: s.name, phone: s.phone, email: s.email, vehicle: s.vehicle,
      job: s.job, jobLabel: JOBS[s.job].label, size: s.size,
      lips: s.lips || null, polish: s.polish || null, jambs: s.jambs || null,
      parts: (s.job === "parts" ? s.parts : []).map(function (k) { return PARTS.filter(function (p) { return p.key === k; })[0].label; }),
      paint: s.paint, total: r.quote.total || 0, comments: s.comments,
      photos: photos.map(function (p) { return p.thumb; })
    });

    if (!SHOP.formEndpoint) { showDone(lead, false); return; }

    var btn = $("button[type=submit]", form);
    btn.disabled = true; btn.textContent = "Sending…";
    post(lead).then(function () { showDone(lead, true); }, function () {
      UI.toast("Could not send automatically. Use email or Instagram instead.");
      showDone(lead, false);
    }).then(function () { btn.disabled = false; btn.textContent = "Send my estimate request"; });
  });

  /* ---- hooks for the rest of the page ----------------------------------- */
  function pickJob(key) {
    $$("input[name=job]", form).forEach(function (i) { i.checked = i.value === key; });
    render();
  }
  function setPaint(p, finish) {
    form.elements.paint.value = paintText(p) + (finish ? ", " + finish + " finish" : "");
    render();
  }

  render();
  return { pickJob: pickJob, setPaint: setPaint, addPhotos: addPhotos };
})();
