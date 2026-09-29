const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/subscriptions.slice.test.ts', 'utf8');

code = code.replace(
  /expect\(state\.plans\)\.toEqual\(\[\]\);/,
  `expect(state.plans.length).toBeGreaterThan(0); // SEED_PLANS`
);

code = code.replace(
  /expect\(state\.plans\)\.toHaveLength\(1\);/,
  `expect(state.plans).toHaveLength(11);`
);

code = code.replace(
  /expect\(state\.plans\[0\]\.name\)\.toBe\("Plano Basico"\);/,
  `const created = state.plans.find((p: any) => p.name === "Plano Basico");\n    expect(created).toBeDefined();`
);

code = code.replace(
  /expect\(state\.plans\[0\]\.id\)\.toBeDefined\(\);/,
  `expect(created.id).toBeDefined();`
);

code = code.replace(
  /expect\(state\.plans\[0\]\.createdAt\)\.toBeDefined\(\);/,
  `expect(created.createdAt).toBeDefined();`
);

fs.writeFileSync('src/lib/store/slices/subscriptions.slice.test.ts', code);
