const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Replace imports
code = code.replace(
  /import { createSubscriptionsSlice, type SubscriptionsSlice } from "\.\/slices\/subscriptions\.slice";/,
  `import { createSubscriptionsSlice, type SubscriptionsSlice } from "./slices/subscriptions.slice";\nimport { createServicesSlice, type ServicesSlice } from "./slices/services.slice";`
);

code = code.replace(
  /SubscriptionsSlice &/,
  `SubscriptionsSlice &\n  ServicesSlice &`
);

code = code.replace(
  /\.\.\.createSubscriptionsSlice\(\.\.\.a\),/,
  `...createSubscriptionsSlice(...a),\n        ...createServicesSlice(...a),`
);

// We know createService was already deleted somehow, so we don't need to substring delete it.
// We just need to remove from BarberState block:
code = code.replace(/\s*services: Service\[\];\n/, '\n');
code = code.replace(/\s*createService: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*updateService: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*deleteService: \([^)]*\) => Promise<StoreResult>;\n/, '\n');

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Patched index.ts for services slice');
