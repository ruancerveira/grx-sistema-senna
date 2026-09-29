const fs = require('fs');
let code = fs.readFileSync('scripts/import-staging.mjs', 'utf8');

const cleanupCode = `
    const cleanRecords = records.map(r => {
      const copy = { ...r };
      delete copy.stripe_price_id;
      delete copy.fee_amount;
      delete copy.customer_phone;
      return copy;
    });
    const { error } = await supabase.from(tableName).insert(cleanRecords);
`;

code = code.replace(/const \{ error \} = await supabase\.from\(tableName\)\.insert\(records\);/, cleanupCode);

fs.writeFileSync('scripts/import-staging.mjs', code);
console.log('Import script patched to handle schema drift.');
