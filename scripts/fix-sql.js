const fs = require('fs');
let file1 = 'supabase/schema_staging_full.sql';
let sql1 = fs.readFileSync(file1, 'utf8');

// Replace $\\$ with $$
sql1 = sql1.split('$\\$').join('$$');

// Fix a->>'time' to (a->>'time')::time
sql1 = sql1.split("a->>'time'").join("(a->>'time')::time");

fs.writeFileSync(file1, sql1);
console.log('Fixed correctly');
