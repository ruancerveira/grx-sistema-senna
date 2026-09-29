const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repositories/core.ts', 'utf8');
code = code.replace(
  /_adminClient = createClient\(url, key, \{ auth: \{ persistSession: false \} \}\);/,
  "_adminClient = createClient(url, key, { auth: { persistSession: false }, db: { schema: process.env.SUPABASE_DB_SCHEMA || 'public' } });"
);
fs.writeFileSync('src/lib/db/repositories/core.ts', code);
console.log('core.ts patched to support schema.');
