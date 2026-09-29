const fs = require('fs');
const path = require('path');

let sql = 'DROP SCHEMA IF EXISTS staging CASCADE;\nCREATE SCHEMA staging;\n';
sql += 'GRANT USAGE ON SCHEMA staging TO anon, authenticated, service_role;\n\n';

// 1. Base schema
let base = fs.readFileSync('supabase/schema.sql', 'utf8');
sql += base + '\n\n';

// 2. Migrations in order
const migrationsDir = 'supabase/migrations';
const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
for (const file of files) {
  if (file.includes('setup_staging')) continue;
  let content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  sql += '-- MIGRATION: ' + file + '\n' + content + '\n\n';
}

// 3. Replace public -> staging
sql = sql.replace(/public\./g, 'staging.');
sql = sql.replace(/"public"/g, '"staging"');
sql = sql.replace(/'public'/g, "'staging'");

sql += '\nGRANT ALL ON ALL TABLES IN SCHEMA staging TO anon, authenticated, service_role;\n';
sql += 'GRANT ALL ON ALL ROUTINES IN SCHEMA staging TO anon, authenticated, service_role;\n';
sql += 'GRANT ALL ON ALL SEQUENCES IN SCHEMA staging TO anon, authenticated, service_role;\n';

fs.writeFileSync('supabase/schema_staging_full.sql', sql);
console.log('Saved to schema_staging_full.sql, size:', sql.length);
