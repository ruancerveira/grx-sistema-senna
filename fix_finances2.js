const fs = require("fs");
let code = fs.readFileSync("src/lib/db/repositories/finances.ts", "utf8");
code = code.replace(/payment_link: \(input as any\)\.paymentLink,\s*payment_link: \(input as any\)\.paymentLink,/g, "payment_link: (input as any).paymentLink,");
fs.writeFileSync("src/lib/db/repositories/finances.ts", code);
