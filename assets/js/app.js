/* ============================================================================
   APP — public page wiring: Instagram reels, job tracker, sticky mobile CTA.
   ========================================================================== */

(function () {
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;

  Store.seed();
  $("#year").textContent = new Date().getFullYear();

  /* ---- "start this estimate" links on the service cards ------------------ */
  $$("[data-pick-job]").forEach(function (a) {
    a.addEventListener("click", function () { Estimate.pickJob(a.dataset.pickJob); });
  });

  /* ---- Instagram reels: official embeds, loaded only when scrolled near -- */
  var reels = $("#reels");
  reels.innerHTML = REELS.map(function (code) {
    var url = "https://www.instagram.com/reel/" + code + "/";
    return '<div class="reel"><blockquote class="instagram-media" data-instgrm-permalink="' + url + '" data-instgrm-version="14">' +
      '<div class="reel-fallback"><strong>Watch on Instagram</strong>' +
      '<a href="' + url + '" target="_blank" rel="noopener">Open this reel from @' + esc(SHOP.instagram) + "</a></div>" +
      "</blockquote></div>";
  }).join("");

  function loadEmbeds() {
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    var s = document.createElement("script");
    s.src = "https://www.instagram.com/embed.js";
    s.async = true;
    document.body.appendChild(s);
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); loadEmbeds(); }
    }, { rootMargin: "500px" });
    io.observe(reels);
  } else {
    loadEmbeds();
  }

  /* ---- job tracker ------------------------------------------------------- */
  var out = $("#track-out");
  var shown = null;

  function renderJob(code) {
    var job = Store.findBy("jobs", "code", code);
    shown = code;
    if (!job) {
      out.innerHTML = '<p class="tk-miss"><b>No job found for ' + esc(code.toUpperCase()) + ".</b> Check the code in your message from the shop, or email " +
        '<a href="mailto:' + SHOP.email + '">' + SHOP.email + "</a>.</p>";
      return;
    }
    var stage = STAGES[job.stage];
    var rail = STAGES.map(function (st, i) {
      return '<li class="' + (i < job.stage ? "done" : i === job.stage ? "now" : "") + '" title="' + esc(st.label) + '"></li>';
    }).join("");
    var notes = (job.notes || []).slice().reverse().map(function (n) {
      return "<li><time>" + esc(UI.stamp(n.at)) + "</time><b>" + esc(n.title) + "</b><p>" + esc(n.text) + "</p></li>";
    }).join("");

    out.innerHTML =
      '<div class="tk-head"><strong>' + esc(job.vehicle) + "</strong>" +
        "<span>" + (job.hex ? '<i style="background:' + esc(job.hex) + '"></i>' : "") + esc(job.paint || "") + "</span></div>" +
      '<div class="tk-now"><b>' + esc(stage.label) + "</b><span>" + esc(stage.blurb) + "</span></div>" +
      '<ol class="rail" aria-label="Stage ' + (job.stage + 1) + " of " + STAGES.length + '">' + rail + "</ol>" +
      '<p class="tk-eta">' + esc(job.code) + " · " + esc(job.job) + (job.eta ? " · Est. ready <b>" + esc(job.eta) + "</b>" : "") + "</p>" +
      '<ul class="tk-notes">' + notes + "</ul>";
  }

  $("#track-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = $("#track-code").value.trim();
    if (code) renderJob(code);
  });
  $("#track-demo").addEventListener("click", function () {
    Store.seed();
    var demo = Store.all("jobs").filter(function (j) { return j.demo; })[0] || Store.all("jobs")[0];
    if (!demo) { UI.toast("No example job is loaded on this browser."); return; }
    $("#track-code").value = demo.code;
    renderJob(demo.code);
  });
  /* The shop console advanced a job in another tab: refresh what is on screen. */
  Store.onChange(function (collection) {
    if (shown && (collection === "jobs" || collection === "*")) renderJob(shown);
  });

  /* ---- sticky mobile CTA: after the hero, hidden while the form is in view */
  var cta = $("#mobile-cta");
  var estimateVisible = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      estimateVisible = entries[0].isIntersecting;
      toggle();
    }).observe($("#estimate"));
  }
  function toggle() { cta.classList.toggle("show", window.scrollY > 520 && !estimateVisible); }
  window.addEventListener("scroll", toggle, { passive: true });
})();
