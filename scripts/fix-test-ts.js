const fs = require('fs');

let srvCode = fs.readFileSync('src/lib/store/slices/services.slice.test.ts', 'utf8');
srvCode = srvCode.replace(/duration: 30/g, 'durationMin: 30');
fs.writeFileSync('src/lib/store/slices/services.slice.test.ts', srvCode);

let subCode = fs.readFileSync('src/lib/store/slices/subscriptions.slice.test.ts', 'utf8');
subCode = subCode.replace(/line: "cabelo"/g, 'line: "club"');
fs.writeFileSync('src/lib/store/slices/subscriptions.slice.test.ts', subCode);
