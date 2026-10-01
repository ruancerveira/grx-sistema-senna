const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Replace imports
code = code.replace(
  /import { createProductsSlice, type ProductsSlice } from "\.\/slices\/products\.slice";/,
  `import { createProductsSlice, type ProductsSlice } from "./slices/products.slice";\nimport { createSubscriptionsSlice, type SubscriptionsSlice } from "./slices/subscriptions.slice";`
);

code = code.replace(
  /ProductsSlice &/,
  `ProductsSlice &\n  SubscriptionsSlice &`
);

code = code.replace(
  /\.\.\.createProductsSlice\(\.\.\.a\),/,
  `...createProductsSlice(...a),\n        ...createSubscriptionsSlice(...a),`
);

// Delete implementations from index.ts
let createStr = code.substring(code.indexOf('createPlan: async'), code.indexOf('updatePlan: async'));
let updateStr = code.substring(code.indexOf('updatePlan: async'), code.indexOf('deletePlan: async'));
let deleteStr = code.substring(code.indexOf('deletePlan: async'), code.indexOf('sellPlan: async'));
let sellPlanStr = code.substring(code.indexOf('sellPlan: async'), code.indexOf('resetDemoData: async'));

code = code.replace(createStr, '');
code = code.replace(updateStr, '');
code = code.replace(deleteStr, '');
code = code.replace(sellPlanStr, '');

code = code.replace(/\s*plans: SEED_PLANS,\n/, '\n');

// Remove from type BarberState block:
code = code.replace(/\s*plans: Plan\[\];\n/, '\n');
code = code.replace(/\s*createPlan: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*updatePlan: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*deletePlan: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*sellPlan: \([^)]*\) => Promise<StoreResult>;\n/, '\n');

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Patched index.ts for subscriptions slice');
