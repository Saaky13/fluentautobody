/* ============================================================================
   ADMIN — the shop console. Estimate requests on one tab, paint jobs on the
   other. Reads and writes the same Store the public site uses.
   ========================================================================== */

(function () {
  var $ = UI.$, esc = UI.esc, money = UI.money;
  var LAST = STAGES.length - 1;
  var tab = "leads";

  Store.seed();

  var STATUS = { "new": "New", contacted: "Contacted", quoted: "Quoted", booked: "Booked" };

  /* ---- metrics + tabs ---------------------------------------------------- */
  function renderChrome() {
    var s = Store.stats();
    $("#metrics").innerHTML =
      '<div class="metric' + (s.newLeads ? " hot" : "") + '"><b>' + s.newLeads + "</b><span>New requests</span></div>" +
      '<div class="metric"><b>' + money(s.pipeline) + "</b><span>Open estimates</span></div>" +
      '<div class="metric"><b>' + s.activeJobs + "</b><span>Jobs in progress</span></div>" +
      '<div class="metric"><b>' + s.readyJobs + "</b><span>Ready for pickup</span></div>";

    $("#tabs").innerHTML =
      '<button class="tab" role="tab" data-tab="leads" aria-selected="' + (tab === "leads") + '">Requests<i>' + s.totalLeads + "</i></button>" +
      '<button class="tab" role="tab" data-tab="jobs" aria-selected="' + (tab === "jobs") + '">Jobs<i>' + s.totalJobs + "</i></button>";
  }

  function fact(label, html) { return html ? "<div><dt>" + label + "</dt><dd>" + html + "</dd></div>" : ""; }
  function yn(v) { return v === "yes" ? "Yes" : v === "no" ? "No" : ""; }

  /* ---- requests ---------------------------------------------------------- */
  function leadCard(l) {
    var options = [];
    if (l.job !== "parts" && l.size === "large") options.push("SUV, truck or van");
    if (l.job === "full" && l.lips) options.push("Lips/spoiler/skirts: " + yn(l.lips));
    if (l.polish) options.push("Polish: " + yn(l.polish));
    if (l.job !== "parts" && l.jambs) options.push("Door jambs: " + yn(l.jambs));

    var thumbs = (l.photos || []).map(function (src, i) {
      return '<div class="thumb"><img src="' + esc(src) + '" alt="Customer photo ' + (i + 1) + '"></div>';
    }).join("");

    var next = "";
    if (l.status === "new") next += '<button class="btn btn-dark btn-sm" data-act="contacted" data-id="' + l.id + '">Mark contacted</button>';
    if (l.status !== "booked") {
      next += '<button class="btn btn-ghost btn-sm" data-act="quote" data-id="' + l.id + '">' + (l.quote ? "Change quote" : "Record quote") + "</button>";
      next += '<button class="btn btn-primary btn-sm" data-act="book" data-id="' + l.id + '">Book the job</button>';
    }

    return '<article class="card">' +
      '<div class="card-top"><span class="code">' + esc(l.ref) + "</span><strong>" + esc(l.name) + "</strong>" +
        '<span class="pill ' + esc(l.status) + '">' + STATUS[l.status] + "</span>" +
        (l.demo ? '<span class="pill demo">Demo</span>' : "") +
        '<span class="when">' + esc(UI.timeAgo(l.createdAt)) + "</span></div>" +
      '<dl class="facts">' +
        fact("Vehicle", esc(l.vehicle || "Not given")) +
        fact("Job", esc(l.jobLabel) + (l.parts && l.parts.length ? ": " + esc(l.parts.join(", ")) : "")) +
        fact("Paint", esc(l.paint)) +
        fact("Options", esc(options.join(" · "))) +
        fact("Phone", '<a href="tel:' + esc(l.phone.replace(/[^\d+]/g, "")) + '">' + esc(l.phone) + "</a>") +
        fact("Email", '<a href="mailto:' + esc(l.email) + '">' + esc(l.email) + "</a>") +
        fact("Ballpark", l.total ? "from " + money(l.total) + " (online)" : "to be quoted") +
        fact("Quote", l.quote ? "<strong>" + money(l.quote) + "</strong>" : "") +
      "</dl>" +
      (l.comments ? '<p class="quote-note">' + esc(l.comments) + "</p>" : "") +
      (thumbs ? '<div class="thumbs">' + thumbs + "</div>" : "") +
      '<div class="actions">' + next +
        '<button class="btn btn-danger btn-sm push" data-act="del-lead" data-id="' + l.id + '">Delete</button></div>' +
    "</article>";
  }

  /* ---- jobs -------------------------------------------------------------- */
  function jobCard(j) {
    var rail = STAGES.map(function (st, i) {
      return '<li class="' + (i < j.stage ? "done" : i === j.stage ? "now" : "") + '"><span>' + esc(st.label) + "</span></li>";
    }).join("");
    var last = j.notes && j.notes.length ? j.notes[j.notes.length - 1] : null;

    return '<article class="card">' +
      '<div class="card-top"><span class="code">' + esc(j.code) + "</span><strong>" + esc(j.vehicle) + "</strong>" +
        (j.demo ? '<span class="pill demo">Demo</span>' : "") +
        '<span class="when">' + esc(j.customer) + (j.phone ? " · " + esc(j.phone) : "") + "</span></div>" +
      '<ol class="stages">' + rail + "</ol>" +
      '<dl class="facts">' +
        fact("Job", esc(j.job)) +
        fact("Paint", (j.hex ? '<i style="background:' + esc(j.hex) + '"></i>' : "") + esc(j.paint)) +
        fact("Ready", esc(j.eta || "Not set")) +
        fact("Quote", j.quote ? money(j.quote) : "") +
      "</dl>" +
      (last ? '<p class="last-note"><time>' + esc(UI.stamp(last.at)) + "</time><b>" + esc(last.title) + ".</b> " + esc(last.text) + "</p>" : "") +
      '<div class="actions">' +
        (j.stage < LAST ? '<button class="btn btn-primary btn-sm" data-act="advance" data-id="' + j.id + '">Advance to ' + esc(STAGES[j.stage + 1].label) + "</button>" : "") +
        (j.stage > 0 ? '<button class="btn btn-ghost btn-sm" data-act="back" data-id="' + j.id + '">Step back</button>' : "") +
        '<button class="btn btn-ghost btn-sm" data-act="note" data-id="' + j.id + '">Add note</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="eta" data-id="' + j.id + '">Set ready date</button>' +
        '<button class="btn btn-danger btn-sm push" data-act="del-job" data-id="' + j.id + '">Delete</button></div>' +
    "</article>";
  }

  function renderPanel() {
    var rows = Store.all(tab);
    var html = rows.map(tab === "leads" ? leadCard : jobCard).join("");
    if (!rows.length) {
      html = tab === "leads"
        ? '<div class="empty"><b>No estimate requests yet.</b>Requests built on this browser land here.</div>'
        : '<div class="empty"><b>No jobs yet.</b>Book a request or add a job with “+ New job”.</div>';
    }
    $("#panel").innerHTML = '<div class="cards">' + html + "</div>";
  }

  function render() { renderChrome(); renderPanel(); }

  /* ---- actions ----------------------------------------------------------- */
  function get(collection, id) {
    return Store.all(collection).filter(function (r) { return r.id === id; })[0];
  }

  function addNote(job, title, text) {
    var notes = (job.notes || []).concat([{ at: new Date().toISOString(), title: title, text: text }]);
    return notes;
  }

  var acts = {
    contacted: function (id) { Store.update("leads", id, { status: "contacted" }); UI.toast("Marked as contacted."); },

    quote: function (id) {
      var l = get("leads", id);
      UI.form({
        title: "Record quote for " + l.name, submit: "Save quote",
        fields: [{ name: "quote", label: "Quoted price, in dollars", type: "number", value: l.quote || l.total || "", required: true }]
      }, function (v) {
        var n = Number(v.quote);
        if (!(n > 0)) { UI.toast("Enter a price above zero."); return; }
        Store.update("leads", id, { quote: n, status: "quoted" });
        UI.toast("Quote saved: " + money(n) + ".");
      });
    },

    book: function (id) {
      var l = get("leads", id);
      UI.form({
        title: "Book " + l.name + "'s job", submit: "Create job",
        note: "Creates a job the customer can track with code " + l.ref + ".",
        fields: [
          { name: "quote", label: "Agreed price, in dollars", type: "number", value: l.quote || l.total || "" },
          { name: "eta", label: "Estimated ready date", value: "", placeholder: "Friday, Jan 8" },
          { name: "note", label: "First note the customer sees", type: "textarea", value: "Estimate approved. Drop-off date confirmed." }
        ]
      }, function (v) {
        var jobText = l.jobLabel + (l.parts && l.parts.length ? ": " + l.parts.join(", ") : "");
        Store.insert("jobs", {
          code: l.ref, customer: l.name, phone: l.phone, vehicle: l.vehicle || "Vehicle not given",
          job: jobText, paint: l.paint, hex: null, stage: 0, eta: v.eta, quote: Number(v.quote) || 0,
          notes: [{ at: new Date().toISOString(), title: STAGES[0].label, text: v.note || STAGES[0].blurb }]
        });
        Store.update("leads", id, { status: "booked", quote: Number(v.quote) || l.quote || 0 });
        tab = "jobs";
        render();
        UI.toast("Job " + l.ref + " created.");
      });
    },

    "del-lead": function (id) {
      var l = get("leads", id);
      if (window.confirm("Delete the request from " + l.name + "? This cannot be undone.")) Store.remove("leads", id);
    },

    advance: function (id) { move(id, 1); },
    back: function (id) { move(id, -1); },

    note: function (id) {
      var j = get("jobs", id);
      UI.form({
        title: "Add a note to " + j.code, submit: "Add note", note: "The customer sees this in the tracker.",
        fields: [
          { name: "title", label: "Title", value: STAGES[j.stage].label, required: true },
          { name: "text", label: "Note", type: "textarea", value: "", placeholder: "Base coat is on, clear goes on this afternoon.", required: true }
        ]
      }, function (v) {
        Store.update("jobs", id, { notes: addNote(j, v.title, v.text) });
        UI.toast("Note added.");
      });
    },

    eta: function (id) {
      var j = get("jobs", id);
      UI.form({
        title: "Ready date for " + j.code, submit: "Save",
        fields: [{ name: "eta", label: "Estimated ready date", value: j.eta || "", placeholder: "Friday, Jan 8" }]
      }, function (v) { Store.update("jobs", id, { eta: v.eta }); });
    },

    "del-job": function (id) {
      var j = get("jobs", id);
      if (window.confirm("Delete job " + j.code + " (" + j.vehicle + ")? This cannot be undone.")) Store.remove("jobs", id);
    }
  };

  function move(id, dir) {
    var j = get("jobs", id);
    var stage = Math.max(0, Math.min(LAST, j.stage + dir));
    if (stage === j.stage) return;
    var patch = { stage: stage };
    if (dir > 0) patch.notes = addNote(j, STAGES[stage].label, STAGES[stage].blurb);
    if (stage === LAST) patch.eta = "Ready now";
    Store.update("jobs", id, patch);
    UI.toast(j.code + " is now at " + STAGES[stage].label + ".");
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab]");
    if (t) { tab = t.dataset.tab; render(); return; }
    var b = e.target.closest("[data-act]");
    if (b && acts[b.dataset.act]) acts[b.dataset.act](b.dataset.id);
  });

  $("#new-job").addEventListener("click", function () {
    UI.form({
      title: "New job", submit: "Create job",
      fields: [
        { name: "customer", label: "Customer name", required: true },
        { name: "phone", label: "Phone", type: "tel" },
        { name: "vehicle", label: "Year, make and model", required: true, placeholder: "2015 Scion FR-S" },
        { name: "job", label: "Job", type: "select", options: Object.keys(JOBS).map(function (k) { return JOBS[k].label; }).concat(["Bodywork", "Custom job"]) },
        { name: "paint", label: "Paint code", placeholder: "NH-0" },
        { name: "quote", label: "Agreed price, in dollars", type: "number" },
        { name: "eta", label: "Estimated ready date", placeholder: "Friday, Jan 8" }
      ]
    }, function (v) {
      var code = Store.code();
      Store.insert("jobs", {
        code: code, customer: v.customer, phone: v.phone, vehicle: v.vehicle, job: v.job,
        paint: v.paint || "Not set", hex: null, stage: 0, eta: v.eta, quote: Number(v.quote) || 0,
        notes: [{ at: new Date().toISOString(), title: STAGES[0].label, text: STAGES[0].blurb }]
      });
      tab = "jobs";
      render();
      UI.toast("Job " + code + " created. Give the customer this code.");
    });
  });

  $("#reseed").addEventListener("click", function () {
    if (window.confirm("Replace everything in this console with the demo data?")) { Store.seed(true); UI.toast("Demo data reloaded."); }
  });
  $("#clear").addEventListener("click", function () {
    if (window.confirm("Delete every request and job stored in this browser? This cannot be undone.")) { Store.reset(); UI.toast("Console cleared."); }
  });

  function tick() {
    $("#clock").textContent = new Date().toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  tick();
  setInterval(tick, 30000);

  Store.onChange(render);
  render();
})();
