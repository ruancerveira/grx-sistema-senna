const fs = require('fs');
let code = fs.readFileSync('scripts/import-staging.mjs', 'utf8');

const cleanupCode = `
      const cleanChunk = chunk.map(r => {
        const copy = { ...r };
        delete copy.stripe_price_id;
        delete copy.fee_amount;
        delete copy.customer_phone;
        return copy;
      });
      const { error } = await supabase.from(table).insert(cleanChunk);
`;

code = code.replace(/const \{ error \} = await supabase\s*\.from\(table\)\s*\.insert\(chunk\);/m, cleanupCode);

fs.writeFileSync('scripts/import-staging.mjs', code);
console.log('Patched correctly this time.');
