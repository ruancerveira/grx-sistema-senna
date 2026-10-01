const fs = require('fs');
let code = fs.readFileSync('src/lib/store/slices/finances.slice.test.ts', 'utf8');
code = code.replace(/const mockRunRemote = vi.fn\(\).mockImplementation\(async \(name, opt, remote, rollback\) => {\n  opt\(\);\n  return { success: true };\n}\);/g, `const mockRunRemote = vi.fn().mockImplementation(async (remote, rollback) => {
  return { ok: true };
});`);
// And also fix result.success to result.ok
code = code.replace(/expect\(result\.success\)\.toBe\(true\);/g, 'expect(result.ok).toBe(true);');
fs.writeFileSync('src/lib/store/slices/finances.slice.test.ts', code);
