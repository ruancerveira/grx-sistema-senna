const fs = require('fs');
let c = fs.readFileSync('src/app/api/auth/login/route.ts', 'utf8');
c = c.replace(
  '  if (authError || !authData.user) {',
  '  console.log("[LOGIN] AuthError:", authError?.message, "Email:", authEmail);\n  if (authError || !authData.user) {\n    console.log("[LOGIN] isStaffConfigured:", isStaffLoginConfigured(), "verifyStaff:", verifyStaffLogin(authEmail, password));'
);
fs.writeFileSync('src/app/api/auth/login/route.ts', c);
