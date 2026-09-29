const fs = require('fs');
let c = fs.readFileSync('src/lib/store/slices/snapshot.slice.ts', 'utf8');
c = c.replace(
  '= (set, get) => ({\n  session: null,',
  '= (set, get) => ({\n  barbers: [],\n  session: null,'
);
fs.writeFileSync('src/lib/store/slices/snapshot.slice.ts', c);
