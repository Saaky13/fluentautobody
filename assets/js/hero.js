/* ============================================================================
   HERO — the car starts in primer with its glass and lights masked. Pick a
   color and it is sprayed on nose to tail; the masking comes off at the end.
   ========================================================================== */

var Hero = (function () {
  var $ = UI.$, $$ = UI.$$;
  var car = $("#car");
  if (!car) return {};

  var wipe = $("#paint-wipe");
  var mist = $("#mist");
  var host = $("#swatches");
  var useBtn = $("#use-color");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var raf = null;
  var current = null;
  var userPicked = false;

  function finish(p) {
    car.style.setProperty("--old", p.hex);
    wipe.setAttribute("x", -1200);
    mist.style.opacity = 0;
    car.classList.add("is-painted");
    raf = null;
  }

  function paint(p, instant) {
    if (raf) { cancelAnimationFrame(raf); finish(current); }
    if (current && current.code === p.code && current.name === p.name) return;
    current = p;

    $("#paint-name").textContent = p.name;
    $("#paint-code").textContent = p.make + " · " + p.code;
    $$(".swatch", host).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.name === p.name ? "true" : "false");
    });

    car.style.setProperty("--new", p.hex);
    if (reduced || instant) { finish(p); return; }

    var start = null, dur = 1500;
    function tick(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / dur);
      var e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var x = -1200 + 1200 * e;
      wipe.setAttribute("x", x);
      mist.setAttribute("cx", x + 1200 - 70);
      mist.style.opacity = Math.sin(Math.PI * t) * .55;
      if (t < 1) raf = requestAnimationFrame(tick); else finish(p);
    }
    raf = requestAnimationFrame(tick);
  }

  host.innerHTML = PAINTS.map(function (p) {
    return '<button class="swatch" type="button" style="--c:' + p.hex + '" data-name="' + UI.esc(p.name) +
           '" aria-pressed="false" aria-label="' + UI.esc(p.name + ", " + p.make + " " + p.code) + '" title="' + UI.esc(p.name) + '"></button>';
  }).join("");

  host.addEventListener("click", function (e) {
    var b = e.target.closest(".swatch");
    if (!b) return;
    userPicked = true;
    useBtn.hidden = false;
    paint(PAINTS.filter(function (p) { return p.name === b.dataset.name; })[0]);
  });

  useBtn.addEventListener("click", function () {
    if (current && window.Estimate && Estimate.setPaint) Estimate.setPaint(current);
    $("#estimate").scrollIntoView();
  });

  /* Show the primer state for a beat, then lay down the house color. */
  setTimeout(function () { if (!userPicked) paint(PAINTS[0]); }, 1300);

  return { paint: paint };
})();
