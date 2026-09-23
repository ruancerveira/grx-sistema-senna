const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repo.ts', 'utf8');

// replace invalid backtick lines
code = code.replace(/await writeAudit\(actor, \"criar\", \"cliente\", data\?\.id \?\? null, [^\n]+/g, 'await writeAudit(actor, "criar", "cliente", data?.id ?? null, Cliente "\" cadastrado.);');
code = code.replace(/await writeAudit\(actor, \"editar\", \"cliente\", id, [^\n]+/g, 'await writeAudit(actor, "editar", "cliente", id, Cliente "\" atualizado.);');

fs.writeFileSync('src/lib/db/repo.ts', code);
