const fs = require('fs');
let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

code = code.replace(
  /export const useBarberStore = create<BarberState>\(\)\(\n\s*\(set, get\) => \{\n\s*const runRemote/m,
  `export const useBarberStore = create<BarberState>()(\n  (...a) => {\n    const [set, get] = a;\n    const snapshotSlice = createSnapshotSlice(...a);\n    const runRemote`
);

// Inject ...snapshotSlice into the returned object.
code = code.replace(
  /return \{\n\s+session: null,\n/,
  `return {\n      ...snapshotSlice,\n`
);

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('patched');
