const fs = require('fs');

let code = fs.readFileSync('src/lib/store/index.ts', 'utf8');

code = code.replace(
  'export interface BarberState extends SnapshotSlice, ClientsSlice {',
  'export interface BarberState extends SnapshotSlice, ClientsSlice {\n  syncMode: "unknown" | "local" | "remote";\n  syncReady: boolean;'
);

code = code.replace(
  '...createClientsSlice(...a),\n      ...snapshotSlice,', // wait, my patch was just `...createClientsSlice(...a),`
  '...createClientsSlice(...a),\n      syncMode: "remote",\n      syncReady: true,'
);
code = code.replace(
  '...createClientsSlice(...a),',
  '...createClientsSlice(...a),\n      syncMode: "remote",\n      syncReady: true,'
);

fs.writeFileSync('src/lib/store/index.ts', code);
console.log('Fixed syncMode');
