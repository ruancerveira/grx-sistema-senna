const fs = require('fs');
let code = fs.readFileSync('vitest.config.ts', 'utf8');
code = code.replace(/environment: 'node',/, "environment: 'node',\n    setupFiles: ['./vitest.setup.ts'],");
fs.writeFileSync('vitest.config.ts', code);
console.log('vitest.config.ts updated');
