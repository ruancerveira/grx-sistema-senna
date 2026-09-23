
const fs = require("fs");
let code = fs.readFileSync("src/lib/validation.ts", "utf8");
const regex = /(export const clientSchema = z\.object\(\{[\s\S]*?planEndDate: z\.string\(\)\.nullable\(\)\.optional\(\),)(\n\}\);)/;
const newFields = `\n  paymentMethod: z.string().nullable().optional(),\n  feeAmount: z.number().nullable().optional(),\n  netPrice: z.number().nullable().optional(),`;
code = code.replace(regex, `$1${newFields}$2`);
fs.writeFileSync("src/lib/validation.ts", code);

