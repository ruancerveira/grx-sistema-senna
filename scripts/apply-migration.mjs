import { readFileSync } from "node:fs";

const file = process.argv[2];
const PAT = process.env.SUPABASE_PAT ?? process.argv[3];
const PROJECT_REF = "fswjogfzcubonixcgfuc";

if (!file || !PAT) {
  console.error("Uso: node scripts/apply-migration.mjs <arquivo.sql> <PAT>");
  process.exit(1);
}

const sql = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${PAT}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ query: sql }),
});

const text = await res.text();
console.log("HTTP", res.status);
console.log(text.slice(0, 2000));