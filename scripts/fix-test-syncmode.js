const fs = require('fs');
let code = fs.readFileSync('src/lib/store.test.ts', 'utf8');
code = code.replace(/      syncMode: 'unknown',\n      syncReady: false,\n/, '');
fs.writeFileSync('src/lib/store.test.ts', code);
console.log('Fixed tests');
