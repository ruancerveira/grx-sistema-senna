const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

const targetStr = "products: [],\r\n          sales: [],\r\n          expenses: [],\r\n      agendaClosures: [],\r\n          audit: pushAudit(";

const replacementStr = `resetDemoData: async () => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") return runRemote(() => remoteMutate.resetOperational());
        set((state) => ({
          clients: [],
          plans: SEED_PLANS,
          services: SEED_SERVICES,
          appointments: [],
          products: [],
          sales: [],
          expenses: [],
      agendaClosures: [],
          audit: pushAudit(`;

code = code.replace(targetStr, replacementStr);

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Restored resetDemoData again');
