const fs = require("fs");
let code = fs.readFileSync("src/lib/validation.ts", "utf8");
code = code.replace(/customPrice: z\.boolean\(\)\.default\(false\),/g, "customPrice: z.boolean().default(false),\n  paymentLink: z.string().trim().url(\"Link inválido\").nullable().optional().or(z.literal('')),");
code = code.replace(/cutsPerMonth: z\.number\(\)\.nullable\(\)\.optional\(\),/g, "cutsPerMonth: z.number().nullable().optional(),\n  paymentLink: z.string().nullable().optional(),");
fs.writeFileSync("src/lib/validation.ts", code);
