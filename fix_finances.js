const fs = require("fs");
let code = fs.readFileSync("src/lib/db/repositories/finances.ts", "utf8");
code = code.replace(/custom_price: input\.customPrice,/g, "custom_price: input.customPrice,\n    payment_link: (input as any).paymentLink,");
code = code.replace(/custom_price: input\.customPrice,/g, "custom_price: input.customPrice,\n      payment_link: (input as any).paymentLink,"); // for patchPlan
fs.writeFileSync("src/lib/db/repositories/finances.ts", code);
