const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Add Expense back to types
if (!code.includes('Expense,')) {
  code = code.replace(/import {([^}]+)type Client,/g, 'import {$1type Client,\n  type Expense,');
}

// Ensure type Expense is imported from @/lib/types
if (!code.includes('type Expense,')) {
    code = code.replace(/type Client,/g, 'type Client, type Expense,');
}

// Let's just fix index.ts imports directly.
// It imports types from "@/lib/types". Let's add Expense there.
code = code.replace(/import {([^}]+)type Client/g, 'import {$1type Expense, type Client');

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Fixed index.ts imports');
