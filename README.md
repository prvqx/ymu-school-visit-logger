# YMU School Visit Logger

A field register for logging school outreach visits. This is the
production build: a static, no-framework front end talking directly to
a live **Supabase Postgres** database, deployed on **Vercel**.

There is no custom backend server — Supabase's auto-generated REST
API (PostgREST) *is* the backend, and the browser calls it directly
through `supabase-js`.

---

## 1. How data flows

```
┌────────────┐        HTTPS         ┌───────────────────┐        SQL        ┌──────────────┐
│  Browser    │  ───────────────▶  │  Supabase PostgREST │  ───────────▶  │  Postgres      │
│  script.js  │  ◀───────────────  │  (auto-generated)    │  ◀───────────  │  `visits` table│
└────────────┘   supabase-js SDK   └───────────────────┘                 └──────────────┘
      ▲
      │ config.js (URL + anon key)
      │ generated at build time
      │
┌────────────┐
│  build.js   │  reads NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY
│ (Vercel     │  from Vercel Project Settings
│  build step)│
└────────────┘
```

1. **On page load**, `script.js` calls `supabase.from('visits').select('*')`
   and renders the results into the register table and the JSON
   preview panel.
2. **On form submit**, it calls `supabase.from('visits').insert([...])`.
   Supabase validates the row against the table's constraints (e.g.
   `not null` on `school`, `date`, `visit_type`) and Row Level
   Security policies before writing it.
3. **Filtering** ("All entries" / "Needs follow-up") never hits the
   network — it's a client-side filter over the array already loaded
   into `state.visits`, which keeps the demo snappy and the API usage
   low.
4. There is **no Node/Express server and no API routes**. The only
   "build step" is `build.js`, a small script that turns two
   environment variables into a `config.js` file the browser can
   `import`.

This is a legitimate architecture for an internal tool with a small,
trusted user base. See **"Hardening the database"** below before
using it for anything more sensitive.

---

## 2. Project structure

```
.
├── index.html          # Dashboard markup: form, table, filters, JSON panel
├── style.css            # Visual design (ledger/register aesthetic)
├── script.js             # Supabase client, CRUD helpers, state, rendering
├── build.js               # Vercel build step → generates config.js
├── config.example.js       # Template showing config.js's shape
├── schema.sql               # Table definition + RLS policies for Supabase
├── vercel.json                # Vercel build configuration
├── .env.example                 # Env var names/template
└── .gitignore
```

`config.js` itself is **generated, not committed** — see below.

---

## 3. Database schema

Run `schema.sql` once in the Supabase SQL editor (or via
`supabase db push` / the CLI). It creates:

| Column            | Type                     | Notes                          |
|-------------------|--------------------------|---------------------------------|
| `id`              | `bigint` (identity)      | Primary key                     |
| `created_at`      | `timestamptz`            | Defaults to `now()`              |
| `school`          | `text`                   | Required                        |
| `date`            | `date`                   | Required                        |
| `visit_type`      | `text`                   | Required                        |
| `notes`           | `text`                   | Optional                        |
| `next_action`     | `text`                   | Optional                        |
| `needs_follow_up` | `boolean`                | Defaults to `false`, required   |

The script also **enables Row Level Security** and adds two policies
that allow the `anon` role (i.e. the public anon key used in the
browser) to `select` and `insert`. Without these policies, Supabase
projects created after RLS became default-on will silently return zero
rows and reject inserts.

---

## 4. Local setup

```bash
# 1. Clone / open the project folder
cd ymu-school-visit-logger

# 2. Point it at your Supabase project for local dev
cp config.example.js config.js
# then edit config.js and paste in your project's URL + anon key
# (found in Supabase → Project Settings → API)

# 3. Serve the static files (any static server works)
npx serve .
# or: python3 -m http.server 5173
```

Because `script.js` is loaded as an ES module and imports from a CDN,
you do need to serve the files over HTTP(S) — opening `index.html`
directly via `file://` will not work in most browsers.

---

## 5. Deploying to Vercel

1. Push this repo to GitHub/GitLab/Bitbucket and import it in Vercel,
   **or** run `vercel` from the project folder with the Vercel CLI.
2. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Vercel runs the `buildCommand` in `vercel.json`
   (`node build.js`), which writes `config.js` from those variables.
4. Vercel serves the folder as a static site — no server runtime, no
   cold starts, nothing to scale.

Because the Supabase anon key is a **public, publishable** key (not a
service-role secret), it is safe to ship to the browser this way — the
real access control lives in the RLS policies on the table, not in
hiding the key.

---

## 6. Hardening the database

The default policies in `schema.sql` allow anyone with the anon key to
read and write every row — fine for an internal prototype, not fine
for anything with sensitive or multi-tenant data. Before widening
access to this app, consider:

- **Add Supabase Auth** and change the policies to
  `using (auth.uid() = user_id)` / `with check (auth.uid() = user_id)`,
  after adding a `user_id uuid references auth.users` column.
- **Split policies further** (e.g. only allow `update`/`delete` on rows
  a user created).
- **Rate limit inserts** at the Supabase/Postgres level if the form
  will be public-facing.

---

## 7. Extending the app

Ideas that fit naturally into the existing structure:

- **Editing/deleting rows**: add `supabase.from('visits').update(...)`
  and `.delete()` helpers next to `fetchVisits`/`insertVisit` in
  `script.js`, plus edit/delete buttons in `renderTable`.
- **Realtime updates**: subscribe with
  `supabase.channel('visits-changes').on('postgres_changes', ...)` so
  the table updates live when a colleague logs a visit elsewhere.
- **Pagination**: add `.range(from, to)` to `fetchVisits` once the
  table grows large.
