const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repo.ts', 'utf8');

const t = '\"Cliente \"\" + input.name + \"\" cadastrado.\"';
const r = '\Cliente \"\\" cadastrado.\';
code = code.replace(t, r);

const t2 = '}'+'\n'+'    expiresAt: now + PUBLIC_CATALOG_CACHE_TTL_MS,'+'\n'+'  };'+'\n'+'  return result;'+'\n'+'}';
const r2 = 'function catalogPrice(services: Service[], serviceId: string): number | null {'+'\n'+'  return services.find((item) => item.id === serviceId)?.price ?? null;'+'\n'+'}';

code = code.replace(t2, r2);

fs.writeFileSync('src/lib/db/repo.ts', code);
