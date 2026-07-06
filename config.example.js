// config.example.js
//
// This file shows the shape that `config.js` must have at runtime.
// `config.js` itself is GENERATED (by build.js, from your environment
// variables) and is git-ignored — never commit real keys.
//
// For local development without running the build step, copy this
// file to `config.js` and fill in your project's values directly:
//
//   cp config.example.js config.js
//
// The Supabase "anon" key is a public, publishable key designed to be
// shipped to the browser — it is safe here as long as Row Level
// Security policies on your tables are configured correctly.

export const SUPABASE_URL = "https://YOUR-PROJECT-REF.supabase.co";
export const SUPABASE_ANON_KEY = "YOUR-PUBLIC-ANON-KEY";
