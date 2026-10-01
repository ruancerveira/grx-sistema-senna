const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/finances.slice.test.ts', 'utf8');
code = code.replace(/let store: ReturnType<typeof createStore[^>]+>>;/g, 'let store: any;');
fs.writeFileSync('src/lib/store/slices/finances.slice.test.ts', code);
