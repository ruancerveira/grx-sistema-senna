const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Fix my mess
code = code.replace(/type Expense, type Client/g, 'type Client');

if (!code.includes('type Expense,')) {
  code = code.replace(/import type {\n/, 'import type {\n  Expense,\n  ExpenseInput,\n');
} else {
  // if it's there but somewhere else, remove it first
}

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Fixed index.ts imports again');
