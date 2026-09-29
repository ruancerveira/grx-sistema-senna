const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/products.slice.test.ts', 'utf8');
code = code.replace(/import { type Product, type ProductInput, type Sale } from "@\/lib\/types";/, 'import { type Product, type Sale } from "@/lib/types";\nimport { type ProductInput } from "@/lib/validation";');
code = code.replace(/createProductsSlice\(set, get, api\)/, 'createProductsSlice(set as any, get as any, api as any)');
fs.writeFileSync('src/lib/store/slices/products.slice.test.ts', code);
