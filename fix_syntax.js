const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repo.ts', 'utf8');
code = code.replace(/    expiresAt: now \+ PUBLIC_CATALOG_CACHE_TTL_MS,[\s\S]*?export async function insertClient/m, 'function catalogPrice(services: Service[], serviceId: string): number | null {\\n  return services.find((item) => item.id === serviceId)?.price ?? null;\\n}\\n\\nexport async function insertClient');
code = code.replace(/\"Cliente \"\" \+ input\.name \+ \"\" cadastrado\.\"/g, '\Cliente \"\\" cadastrado.\');
fs.writeFileSync('src/lib/db/repo.ts', code);
