const fs = require('fs');
let code = fs.readFileSync('scripts/import-staging.mjs', 'utf8');

const cleanupCode = `
      const cleanChunk = chunk.map(r => {
        const copy = { ...r };
        delete copy.stripe_price_id;
        delete copy.fee_amount;
        delete copy.customer_phone;
        delete copy.net_price;
        delete copy.rejection_code;
        delete copy.payment_method;
        return copy;
      });
      const { error } = await supabase.from(table).insert(cleanChunk);
`;

code = code.replace(/const cleanChunk = chunk\.map\([\s\S]*?const \{ error \} = await supabase\.from\(table\)\.insert\(cleanChunk\);/, cleanupCode);

fs.writeFileSync('scripts/import-staging.mjs', code);
console.log('Patched with payment_method.');
