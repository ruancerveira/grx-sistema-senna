const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/subscriptions.slice.ts', 'utf8');
code = code.replace(/plans: \[\],/, 'plans: SEED_PLANS,');
code = code.replace(/import { planIdForLine, sortPlansStable } from "@\/lib\/plans";/, 'import { planIdForLine, sortPlansStable } from "@/lib/plans";\nimport { SEED_PLANS } from "@/lib/seed";');
fs.writeFileSync('src/lib/store/slices/subscriptions.slice.ts', code);

let indexCode = fs.readFileSync('src/lib/store/index.ts', 'utf8');
indexCode = indexCode.replace(/clients: \[\],\n\s*services: SEED_SERVICES,/, 'clients: [],\n          plans: SEED_PLANS,\n          services: SEED_SERVICES,');
fs.writeFileSync('src/lib/store/index.ts', indexCode);
