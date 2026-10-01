const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/finances.slice.test.ts', 'utf8');
code = code.replace(/import { type Expense, type ExpenseInput } from "@\/lib\/types";/, 'import { type Expense } from "@/lib/types";\nimport { type ExpenseInput } from "@/lib/validation";');
fs.writeFileSync('src/lib/store/slices/finances.slice.test.ts', code);
