/* ============================================================================
   HERO — the paint picker beside the 3D booth. This file owns the swatches,
   finishes and labels; booth.js owns the 3D car and plugs in with
   Hero.attach(). The car starts in primer, masked, and each pick is sprayed on.
   ========================================================================== */

var Hero = (function () {
  var $ = UI.$, $$ = UI.$$;
  var host = $("#swatches");
  if (!host) return {};

  var finHost = $("#finishes");
  var useBtn = $("#use-color");
  var stateEl = $("#booth-state");
  var booth = null;          // set by booth.js once the model is on screen
  var current = null;        // paint object
  var finish = null;         // key into FINISHES

  function show() {
    $("#paint-name").textContent = current.name;
    $("#paint-code").textContent = current.make + " · " + current.code + " · " + FINISHES[finish].label;
    $$(".swatch", host).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.name === current.name ? "true" : "false");
    });
    $$("button", finHost).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.finish === finish ? "true" : "false");
    });
  }

  function spray(instant) {
    if (!booth) return;
    var p = current, f = finish;
    if (stateEl) stateEl.textContent = "Spraying " + p.name;
    booth.paint(p.hex, FINISHES[f], instant, function () {
      if (stateEl && current === p && finish === f) stateEl.textContent = p.name + " · " + FINISHES[f].label.toLowerCase() + " · cured";
    });
  }

  function paint(p, f, instant) {
    f = f || p.finish || "gloss";
    if (current && current.name === p.name && current.hex === p.hex && finish === f) return;
    current = p; finish = f;
    show();
    spray(instant);
  }

  host.innerHTML = PAINTS.map(function (p) {
    return '<button class="swatch" type="button" style="--c:' + p.hex + '" data-name="' + UI.esc(p.name) +
           '" aria-pressed="false" aria-label="' + UI.esc(p.name + ", " + p.make + " " + p.code) + '" title="' + UI.esc(p.name) + '"></button>';
  }).join("") +
    '<label class="swatch swatch-any" data-name="Custom color" aria-pressed="false" title="Any color you want">' +
    '<input type="color" id="any-color" value="#ff5a1f" aria-label="Pick any color"></label>';

  finHost.innerHTML = Object.keys(FINISHES).map(function (k) {
    return '<button type="button" data-finish="' + k + '" aria-pressed="false">' + FINISHES[k].label + "</button>";
  }).join("");

  host.addEventListener("click", function (e) {
    var b = e.target.closest("button.swatch");
    if (!b) return;
    useBtn.hidden = false;
    paint(PAINTS.filter(function (p) { return p.name === b.dataset.name; })[0]);
  });

  $("#any-color").addEventListener("change", function (e) {
    useBtn.hidden = false;
    var hex = e.target.value;
    e.target.parentNode.style.setProperty("--c", hex);
    paint({ name: "Custom color", code: hex.toUpperCase(), make: "Your mix", hex: hex }, finish || "gloss");
  });

  finHost.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    useBtn.hidden = false;
    paint(current || PAINTS[0], b.dataset.finish);
  });

  useBtn.addEventListener("click", function () {
    if (current && window.Estimate && Estimate.setPaint) Estimate.setPaint(current, FINISHES[finish].label.toLowerCase());
    $("#estimate").scrollIntoView();
  });

  /* booth.js calls this when the car is on screen: hold the primer state for
     a beat, then lay down the house color (or whatever was picked meanwhile). */
  function attach(api) {
    booth = api;
    if (current) { spray(false); return; }      // picked while the car was loading
    setTimeout(function () { if (!current) paint(PAINTS[0]); }, 2600);
  }

  return { paint: paint, attach: attach };
})();
