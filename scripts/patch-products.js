const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Replace imports
code = code.replace(
  /import { createFinancesSlice, type FinancesSlice } from "\.\/slices\/finances\.slice";/,
  `import { createFinancesSlice, type FinancesSlice } from "./slices/finances.slice";\nimport { createProductsSlice, type ProductsSlice } from "./slices/products.slice";`
);

code = code.replace(
  /FinancesSlice &/,
  `FinancesSlice &\n  ProductsSlice &`
);

code = code.replace(
  /\.\.\.createFinancesSlice\(\.\.\.a\),/,
  `...createFinancesSlice(...a),\n        ...createProductsSlice(...a),`
);

// Delete the implementations from index.ts
// products: [], sales: [], 
// createProduct, updateProduct, deleteProduct, sellProduct, restockProduct

const restockProductIndex = code.indexOf('restockProduct: async (productId, quantity, customCostPrice) => {');
if (restockProductIndex !== -1) {
  let createProductIndex = code.indexOf('createProduct: async (input) => {');
  let productsArrIndex = code.lastIndexOf('products: [],', createProductIndex);
  let sellPlanIndex = code.indexOf('sellPlan: async (clientId, planId, paymentMethod) => {', createProductIndex);
  
  if (productsArrIndex !== -1 && restockProductIndex !== -1) {
    let restockProductEnd = code.indexOf('products: [],', restockProductIndex);
    if (restockProductEnd !== -1) {
      // Keep sellPlan if we have to! Wait! Is sellPlan between sellProduct and restockProduct? Yes!
      // I should surgically remove them.
      
      code = code.replace(/\s*products: \[\],\n/, '\n');
      code = code.replace(/\s*sales: \[\],\n/, '\n');

      let createStr = code.substring(code.indexOf('createProduct: async'), code.indexOf('updateProduct: async'));
      let updateStr = code.substring(code.indexOf('updateProduct: async'), code.indexOf('deleteProduct: async'));
      let deleteStr = code.substring(code.indexOf('deleteProduct: async'), code.indexOf('sellProduct: async'));
      let sellProdStr = code.substring(code.indexOf('sellProduct: async'), code.indexOf('sellPlan: async'));
      let restockStr = code.substring(code.indexOf('restockProduct: async'), code.indexOf('products: [],', code.indexOf('restockProduct: async')));

      code = code.replace(createStr, '');
      code = code.replace(updateStr, '');
      code = code.replace(deleteStr, '');
      code = code.replace(sellProdStr, '');
      code = code.replace(restockStr, '');
    }
  }
}

// Remove from type BarberState block:
code = code.replace(/\s*products: Product\[\];\n/, '\n');
code = code.replace(/\s*sales: Sale\[\];\n/, '\n');
code = code.replace(/\s*createProduct: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*updateProduct: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*deleteProduct: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*sellProduct: \([^)]*\) => Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*restockProduct: \([\s\S]*?\) => Promise<StoreResult>;\n/, '\n');

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Patched index.ts for products slice');
