/* ============================================================================
   STORE — persistence layer (same pattern as the Lenny's Auto foundation)
   ----------------------------------------------------------------------------
   Estimate requests ("leads") and paint jobs ("jobs") go through this one
   module. Nothing else touches localStorage. Point `adapter` at a REST API
   and the public site and the shop console become networked at once.

   CURRENT ADAPTER: browser localStorage — one browser on one machine. A
   request built on a customer's phone does NOT appear in the shop console
   on another device. Delivery to the shop is handled in estimate.js.
   ========================================================================== */

var Store = (function () {
  var NS = "fluent.v1.";
  var listeners = [];

  var adapter = {
    read: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(NS + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    write: function (key, value) {
      try { window.localStorage.setItem(NS + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove: function (key) {
      try { window.localStorage.removeItem(NS + key); } catch (e) {}
    }
  };

  function emit(collection) {
    listeners.forEach(function (fn) { try { fn(collection); } catch (e) {} });
  }

  /* Another tab changed the data (e.g. the console advanced a job). */
  window.addEventListener("storage", function (e) {
    if (e.key && e.key.indexOf(NS) === 0) emit(e.key.slice(NS.length));
  });

  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* Reference code a customer can read over the phone: FA-7K3RM */
  function code() {
    var chars = "ACDEFHJKLMNPRTUVWXY3479";
    var out = "";
    for (var i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return "FA-" + out;
  }

  function all(collection) { return adapter.read(collection, []); }

  function saveAll(collection, rows) {
    var ok = adapter.write(collection, rows);
    emit(collection);
    return ok;
  }

  function insert(collection, row) {
    row.id = row.id || uid(collection.slice(0, 3));
    row.createdAt = row.createdAt || new Date().toISOString();
    var rows = all(collection);
    rows.unshift(row);
    if (!saveAll(collection, rows) && row.photos && row.photos.length) {
      // Storage is full — keep the request, drop the thumbnails.
      row.photos = [];
      saveAll(collection, rows);
    }
    return row;
  }

  function update(collection, id, patch) {
    var rows = all(collection);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === id) {
        for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) rows[i][k] = patch[k];
        saveAll(collection, rows);
        return rows[i];
      }
    }
    return null;
  }

  function remove(collection, id) {
    saveAll(collection, all(collection).filter(function (r) { return r.id !== id; }));
  }

  function findBy(collection, field, value) {
    var want = String(value).trim().toUpperCase();
    var rows = all(collection);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][field]).toUpperCase() === want) return rows[i];
    }
    return null;
  }

  /* ---- demo data: fictional customers, clearly removable ---------------- */
  function hoursAgo(h) { return new Date(Date.now() - h * 3600000).toISOString(); }

  function seed(force) {
    if (!force && adapter.read("seeded", false)) return false;

    saveAll("jobs", [
      {
        id: "job_demo1", code: "FA-7K3RM", demo: true,
        customer: "Marcus L.", phone: "(408) 555-0142",
        vehicle: "2015 Scion FR-S", job: "Full car, with disassembly",
        paint: "Championship White · NH-0", hex: "#f1f0ea",
        stage: 3, eta: "Friday", quote: 4500, createdAt: hoursAgo(96),
        notes: [
          { at: hoursAgo(96), title: "Booked",          text: "Estimate approved. Drop-off set for Monday morning." },
          { at: hoursAgo(72), title: "Dropped off",     text: "Car checked in. Bumpers, lights, handles and mirrors coming off today." },
          { at: hoursAgo(50), title: "Prep & bodywork", text: "Two door dings pulled, quarter panel blocked flat. Whole car in primer." },
          { at: hoursAgo(6),  title: "Paint",           text: "Door jambs done first. Base coat is on, clear goes on this afternoon." }
        ]
      },
      {
        id: "job_demo2", code: "FA-C4TXA", demo: true,
        customer: "Dani O.", phone: "(408) 555-0198",
        vehicle: "1999 Honda Civic Si", job: "Full car, no disassembly",
        paint: "Phoenix Yellow · Y-56", hex: "#f0d01c",
        stage: 2, eta: "Next Wednesday", quote: 3000, createdAt: hoursAgo(40),
        notes: [
          { at: hoursAgo(40), title: "Booked",          text: "Estimate approved with polish added." },
          { at: hoursAgo(26), title: "Dropped off",     text: "Car checked in. Old clear is peeling on the roof and hood." },
          { at: hoursAgo(4),  title: "Prep & bodywork", text: "Roof and hood sanded back. Masking trim and glass next." }
        ]
      },
      {
        id: "job_demo3", code: "FA-9PWDU", demo: true,
        customer: "Sam P.", phone: "(408) 555-0177",
        vehicle: "2008 Infiniti G37", job: "Parts: front bumper, hood",
        paint: "Black Obsidian · KH3", hex: "#141516",
        stage: 5, eta: "Ready now", quote: 950, createdAt: hoursAgo(120),
        notes: [
          { at: hoursAgo(120), title: "Booked",        text: "Bumper and hood respray, color-matched to KH3." },
          { at: hoursAgo(98),  title: "Dropped off",   text: "Parts removed and tagged." },
          { at: hoursAgo(76),  title: "Prep & bodywork", text: "Rock chips filled on the hood, bumper scuffs sanded out." },
          { at: hoursAgo(52),  title: "Paint",         text: "Base and clear on both parts." },
          { at: hoursAgo(28),  title: "Cure & finish", text: "Polished and refitted. Panel gaps checked." },
          { at: hoursAgo(20),  title: "Ready",         text: "Ready for pickup any time." }
        ]
      }
    ]);

    saveAll("leads", [
      {
        id: "lea_demo1", ref: "FA-W3NKE", demo: true, status: "new",
        name: "Jordan K.", phone: "(408) 555-0110", email: "jordan@example.com",
        vehicle: "2012 Subaru WRX", job: "full", jobLabel: "Full car, no disassembly",
        size: "car", lips: "yes", polish: "yes", jambs: "no", parts: [],
        paint: "World Rally Blue · 02C", total: 3150,
        comments: "Clear coat is failing on the roof and trunk. Want it back to factory blue.",
        photos: [], createdAt: hoursAgo(0.6)
      },
      {
        id: "lea_demo2", ref: "FA-H7DMA", demo: true, status: "contacted",
        name: "Alex R.", phone: "(408) 555-0163", email: "alex@example.com",
        vehicle: "2006 Lexus IS 350", job: "parts", jobLabel: "Part or parts",
        size: "car", lips: null, polish: "no", jambs: null, parts: ["Front bumper", "Fender"],
        paint: "Same as current color", total: 800,
        comments: "Scraped a pole. Bumper and driver fender.",
        photos: [], createdAt: hoursAgo(22)
      }
    ]);

    adapter.write("seeded", true);
    return true;
  }

  function reset() {
    ["jobs", "leads"].forEach(adapter.remove);
    adapter.write("seeded", true);   // stay empty; do not re-seed on next load
    emit("*");
  }

  function stats() {
    var leads = all("leads"), jobs = all("jobs");
    var open = leads.filter(function (l) { return l.status !== "booked"; });
    return {
      newLeads:   leads.filter(function (l) { return l.status === "new"; }).length,
      openLeads:  open.length,
      pipeline:   open.reduce(function (s, l) { return s + (l.quote || l.total || 0); }, 0),
      activeJobs: jobs.filter(function (j) { return j.stage < STAGES.length - 1; }).length,
      readyJobs:  jobs.filter(function (j) { return j.stage === STAGES.length - 1; }).length,
      totalLeads: leads.length, totalJobs: jobs.length
    };
  }

  return {
    all: all, insert: insert, update: update, remove: remove, findBy: findBy,
    seed: seed, reset: reset, stats: stats, code: code,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
