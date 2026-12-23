/* ============================================================================
   UI — shared helpers for both pages: selectors, formatters, toasts, modals.
   ========================================================================== */

var UI = (function () {
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }

  function timeAgo(iso) {
    var mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + (hrs === 1 ? " hour ago" : " hours ago");
    var days = Math.round(hrs / 24);
    return days + (days === 1 ? " day ago" : " days ago");
  }

  function stamp(iso) {
    return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  /* ---- toast ----------------------------------------------------------- */
  function toast(msg) {
    var host = $(".toast-host");
    if (!host) {
      host = document.createElement("div");
      host.className = "toast-host";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3200);
    setTimeout(function () { t.remove(); }, 3700);
  }

  /* ---- modal form ------------------------------------------------------
     UI.form({ title, submit, fields: [{ name, label, type, value, options,
     placeholder, required }] }, function (values) { ... })               */
  function form(spec, onSubmit) {
    var back = document.createElement("div");
    back.className = "modal-back";
    var rows = spec.fields.map(function (f) {
      var id = "mf-" + f.name;
      var req = f.required ? " required" : "";
      var control;
      if (f.type === "select") {
        control = '<select id="' + id + '" name="' + f.name + '">' + f.options.map(function (o) {
          var v = typeof o === "string" ? o : o.value;
          var l = typeof o === "string" ? o : o.label;
          return '<option value="' + esc(v) + '"' + (String(v) === String(f.value) ? " selected" : "") + ">" + esc(l) + "</option>";
        }).join("") + "</select>";
      } else if (f.type === "textarea") {
        control = '<textarea id="' + id + '" name="' + f.name + '" rows="3" placeholder="' + esc(f.placeholder || "") + '"' + req + ">" + esc(f.value || "") + "</textarea>";
      } else {
        control = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type || "text") + '" value="' + esc(f.value || "") +
                  '" placeholder="' + esc(f.placeholder || "") + '"' + req + ">";
      }
      return '<label class="mf-row" for="' + id + '"><span>' + esc(f.label) + "</span>" + control + "</label>";
    }).join("");

    back.innerHTML =
      '<form class="modal" role="dialog" aria-modal="true" aria-label="' + esc(spec.title) + '">' +
        '<h3>' + esc(spec.title) + "</h3>" +
        (spec.note ? '<p class="modal-note">' + esc(spec.note) + "</p>" : "") +
        rows +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-ghost" data-close>Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + esc(spec.submit || "Save") + "</button>" +
        "</div>" +
      "</form>";

    function close() {
      document.removeEventListener("keydown", onKey);
      back.remove();
    }
    function onKey(e) { if (e.key === "Escape") close(); }

    back.addEventListener("mousedown", function (e) { if (e.target === back) close(); });
    $("[data-close]", back).addEventListener("click", close);
    $("form", back).addEventListener("submit", function (e) {
      e.preventDefault();
      var values = {};
      spec.fields.forEach(function (f) { values[f.name] = $("[name=" + f.name + "]", back).value.trim(); });
      close();
      onSubmit(values);
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    var first = $("input, select, textarea", back);
    if (first) first.focus();
  }

  return { $: $, $$: $$, esc: esc, money: money, timeAgo: timeAgo, stamp: stamp, toast: toast, form: form };
})();
