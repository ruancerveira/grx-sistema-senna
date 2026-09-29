const fs = require('fs');

let ss = fs.readFileSync('src/lib/store/slices/snapshot.slice.ts', 'utf8');
ss = ss.replace(/res\.data\?\.user/g, '(res.data as any)?.user');
ss = ss.replace(/session: res\.data\.user/g, 'session: (res.data as any).user');
fs.writeFileSync('src/lib/store/slices/snapshot.slice.ts', ss);

let ct = fs.readFileSync('src/lib/db/repositories/core.ts', 'utf8');
ct = ct.replace(/db: \{ schema: process\.env\.SUPABASE_DB_SCHEMA \|\| 'public' \}/, "db: { schema: (process.env.SUPABASE_DB_SCHEMA || 'public') as 'public' }");
fs.writeFileSync('src/lib/db/repositories/core.ts', ct);

let st = fs.readFileSync('src/lib/db/repositories/subscriptions.test.ts', 'utf8');
st = st.replace(/expect\(res\.error\)/, "expect((res as any).error)");
fs.writeFileSync('src/lib/db/repositories/subscriptions.test.ts', st);

console.log('Fixed TS errors.');
