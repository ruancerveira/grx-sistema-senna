const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

// Remove Expense from imports
// It's probably `import { Client, ClientInput, Service, ServiceInput, Expense, ExpenseInput, ...`
code = code.replace(/Expense,\s*/g, '');
code = code.replace(/ExpenseInput,\s*/g, '');

// Import FinancesSlice
code = code.replace(
  /import { createAppointmentsSlice, type AppointmentsSlice } from "\.\/slices\/appointments\.slice";/,
  `import { createAppointmentsSlice, type AppointmentsSlice } from "./slices/appointments.slice";\nimport { createFinancesSlice, type FinancesSlice } from "./slices/finances.slice";`
);

// Add FinancesSlice to BarberState
code = code.replace(
  /AppointmentsSlice &/,
  `AppointmentsSlice &\n  FinancesSlice &`
);

// Remove expenses slice logic from BarberState
// 1. `expenses: Expense[];`
code = code.replace(/\s*expenses:\s*Expense\[\];\n/, '\n');

// 2. `createExpense`, `updateExpense`, `deleteExpense` signatures
code = code.replace(/\s*createExpense:\s*\([^)]*\)\s*=>\s*Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*updateExpense:\s*\([^)]*\)\s*=>\s*Promise<StoreResult>;\n/, '\n');
code = code.replace(/\s*deleteExpense:\s*\([^)]*\)\s*=>\s*Promise<StoreResult>;\n/, '\n');

// Add to createStore
code = code.replace(
  /\.\.\.createAppointmentsSlice\(set, get\),/,
  `...createAppointmentsSlice(set, get),\n    ...createFinancesSlice(set, get),`
);

// 3. Remove initial `expenses: [],`
// Be careful not to remove it inside createStore if it's there.
code = code.replace(/\s*expenses:\s*\[\],\n/, '\n');

// 4. Remove `createExpense: async (input) => { ... },` block
// We can use a regex if we assume the structure, or index of.
const createExpenseIndex = code.indexOf('createExpense: async (input) => {');
if (createExpenseIndex !== -1) {
  let endIndex = code.indexOf('updateExpense: async (id, input) => {', createExpenseIndex);
  if (endIndex !== -1) {
    code = code.substring(0, createExpenseIndex) + code.substring(endIndex);
  }
}

const updateExpenseIndex = code.indexOf('updateExpense: async (id, input) => {');
if (updateExpenseIndex !== -1) {
  let endIndex = code.indexOf('deleteExpense: async (id) => {', updateExpenseIndex);
  if (endIndex !== -1) {
    code = code.substring(0, updateExpenseIndex) + code.substring(endIndex);
  }
}

const deleteExpenseIndex = code.indexOf('deleteExpense: async (id) => {');
if (deleteExpenseIndex !== -1) {
  // It ends before `services: []` or `products: []` or something.
  // Find the end by looking for the next top-level key.
  let endIndex = code.indexOf('services: [],', deleteExpenseIndex);
  if (endIndex === -1) endIndex = code.indexOf('products: [],', deleteExpenseIndex);
  
  if (endIndex !== -1) {
    code = code.substring(0, deleteExpenseIndex) + code.substring(endIndex);
  }
}

// 5. Remove `expenses: []` in loadSnapshot. Wait! `loadSnapshot` was moved to `snapshot.slice.ts`!
// Wait, `loadSnapshot` is in `snapshot.slice.ts`, not `index.ts`. Wait! Is `snapshot.slice.ts` updating `expenses`?
// Yes! `snapshot.slice.ts` calls `set({ clients, services, expenses, products ... })`.
// Wait! `FinancesSlice` defines `expenses`, but does `snapshot.slice.ts` need `Expense` import?
// We will let `tsc` tell us if we broke `snapshot.slice.ts`.

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Fixed index.ts for finances slice');
