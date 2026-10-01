const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repositories/subscriptions.test.ts', 'utf8');

// O problema é que o arquivo tem o literal:
// writeAudit: vi.fn(),\n  safeNotify: vi.fn(),
// escrito exatamente assim no source (com barra n literal)
code = code.replace(/writeAudit: vi\.fn\(\),\\n  safeNotify: vi\.fn\(\),/g, 'writeAudit: vi.fn(),\nsafeNotify: vi.fn(),');

fs.writeFileSync('src/lib/db/repositories/subscriptions.test.ts', code);
