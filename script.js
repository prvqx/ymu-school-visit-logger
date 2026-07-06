// script.js
// -----------------------------------------------------------------
// Application logic for the YMU School Visit Logger.
//
// Data flow:
//   1. Read Supabase project credentials from config.js (generated
//      at build time — see build.js and README.md).
//   2. Create a single Supabase client using the official CDN build
//      of @supabase/supabase-js, loaded as an ES module.
//   3. Wrap the two operations this app needs — SELECT and INSERT —
//      in small async helper functions.
//   4. Keep one source of truth in memory (`state`) and re-render the
//      table, filter chips, and JSON preview from it whenever it
//      changes.
// -----------------------------------------------------------------

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// ---- 1 & 2. Configuration + client ------------------------------

let SUPABASE_URL;
let SUPABASE_ANON_KEY;

try {
  ({ SUPABASE_URL, SUPABASE_ANON_KEY } = await import("./config.js"));
} catch (err) {
  // config.js doesn't exist yet — most likely a fresh clone that
  // hasn't run `cp config.example.js config.js` or the Vercel build.
  console.error("Could not load config.js:", err);
}

const configIsValid =
  typeof SUPABASE_URL === "string" &&
  SUPABASE_URL.startsWith("http") &&
  typeof SUPABASE_ANON_KEY === "string" &&
  SUPABASE_ANON_KEY.length > 10;

const supabase = configIsValid
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// ---- 3. Database helpers -----------------------------------------

const TABLE = "visits";

/** Fetch every visit, most recent first. */
async function fetchVisits() {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .order("date", { ascending: false })
    .order("id", { ascending: false });

  if (error) throw error;
  return data;
}

/** Insert one new visit record. Returns the row Supabase created. */
async function insertVisit(record) {
  const { data, error } = await supabase
    .from(TABLE)
    .insert([record])
    .select();

  if (error) throw error;
  return data?.[0];
}

// ---- 4. State ------------------------------------------------------

const state = {
  visits: [],       // everything currently loaded from the database
  filter: "all",    // "all" | "follow-up"
};

function getFilteredVisits() {
  if (state.filter === "follow-up") {
    return state.visits.filter((v) => v.needs_follow_up);
  }
  return state.visits;
}

// ---- DOM references ------------------------------------------------

const els = {
  connectionDot: document.getElementById("connectionDot"),
  connectionText: document.getElementById("connectionText"),

  form: document.getElementById("visitForm"),
  submitBtn: document.getElementById("submitBtn"),
  formMessage: document.getElementById("formMessage"),

  filterAll: document.getElementById("filterAll"),
  filterFollowUp: document.getElementById("filterFollowUp"),
  resultCount: document.getElementById("resultCount"),

  tableBody: document.getElementById("visitsTableBody"),
  jsonPreview: document.getElementById("jsonPreview"),
  jsonHint: document.getElementById("jsonHint"),
};

// ---- Rendering -------------------------------------------------------

function setConnectionStatus(status, label) {
  els.connectionDot.classList.remove("is-live", "is-error");
  if (status === "live") els.connectionDot.classList.add("is-live");
  if (status === "error") els.connectionDot.classList.add("is-error");
  els.connectionText.textContent = label;
}

function formatDate(isoDate) {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value ?? "";
  return div.innerHTML;
}

function renderTable(visits) {
  if (visits.length === 0) {
    els.tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">
          ${
            state.filter === "follow-up"
              ? "No visits currently need follow-up."
              : "No visits logged yet — use the form to add the first one."
          }
        </td>
      </tr>`;
    return;
  }

  els.tableBody.innerHTML = visits
    .map((visit) => {
      const badge = visit.needs_follow_up
        ? `<span class="stamp">Follow-up</span>`
        : `<span class="stamp stamp--clear">Clear</span>`;

      return `
        <tr>
          <td class="school-cell">${escapeHtml(visit.school)}</td>
          <td>${formatDate(visit.date)}</td>
          <td>${escapeHtml(visit.visit_type)}</td>
          <td class="notes-cell">${escapeHtml(visit.notes) || "—"}</td>
          <td class="next-action-cell">${escapeHtml(visit.next_action) || "—"}</td>
          <td>${badge}</td>
        </tr>`;
    })
    .join("");
}

function renderJsonPreview(visits) {
  els.jsonPreview.textContent = JSON.stringify(visits, null, 2);
  els.jsonHint.textContent =
    state.filter === "follow-up"
      ? "Showing: needs_follow_up = true"
      : "Showing: all entries";
}

function renderCount(visits) {
  els.resultCount.textContent = `${visits.length} ${
    visits.length === 1 ? "entry" : "entries"
  }`;
}

/** Single re-render entry point — call after any state change. */
function render() {
  const filtered = getFilteredVisits();
  renderTable(filtered);
  renderJsonPreview(filtered);
  renderCount(filtered);
}

// ---- Event handlers ----------------------------------------------------

function setFilter(filter) {
  state.filter = filter;
  els.filterAll.classList.toggle("is-active", filter === "all");
  els.filterFollowUp.classList.toggle("is-active", filter === "follow-up");
  render();
}

els.filterAll.addEventListener("click", () => setFilter("all"));
els.filterFollowUp.addEventListener("click", () => setFilter("follow-up"));

function showFormMessage(text, kind) {
  els.formMessage.textContent = text;
  els.formMessage.classList.remove("is-success", "is-error");
  if (kind) els.formMessage.classList.add(`is-${kind}`);
}

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!supabase) {
    showFormMessage(
      "Not connected to Supabase — check config.js / environment variables.",
      "error"
    );
    return;
  }

  const formData = new FormData(els.form);
  const record = {
    school: String(formData.get("school") || "").trim(),
    date: String(formData.get("date") || ""),
    visit_type: String(formData.get("visit_type") || ""),
    notes: String(formData.get("notes") || "").trim() || null,
    next_action: String(formData.get("next_action") || "").trim() || null,
    needs_follow_up: formData.get("needs_follow_up") === "on",
  };

  if (!record.school || !record.date || !record.visit_type) {
    showFormMessage("School, date, and visit type are required.", "error");
    return;
  }

  els.submitBtn.disabled = true;
  els.submitBtn.textContent = "Logging…";
  showFormMessage("");

  try {
    const created = await insertVisit(record);
    if (created) {
      state.visits.unshift(created);
      render();
    }
    els.form.reset();
    showFormMessage("Visit logged.", "success");
  } catch (err) {
    console.error("Insert failed:", err);
    showFormMessage(err.message || "Could not save that visit.", "error");
  } finally {
    els.submitBtn.disabled = false;
    els.submitBtn.textContent = "Log visit";
  }
});

// ---- Boot ------------------------------------------------------------

async function init() {
  // Default the date field to today for convenience.
  const dateInput = document.getElementById("date");
  dateInput.value = new Date().toISOString().slice(0, 10);

  if (!supabase) {
    setConnectionStatus("error", "Not configured");
    els.tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">
          Missing Supabase configuration. Copy config.example.js to
          config.js (or run the Vercel build) and reload.
        </td>
      </tr>`;
    return;
  }

  setConnectionStatus("idle", "Connecting…");

  try {
    state.visits = await fetchVisits();
    setConnectionStatus("live", "Connected");
    render();
  } catch (err) {
    console.error("Initial fetch failed:", err);
    setConnectionStatus("error", "Connection failed");
    els.tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">Could not load visits: ${escapeHtml(err.message)}</td>
      </tr>`;
  }
}

init();
