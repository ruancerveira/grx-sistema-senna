const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");
code = code.replace(/endDate: "",/g, "endDate: \"\",\n      paymentLink: \"\",");
code = code.replace(/endDate: plan\.endDate \?\? "",/g, "endDate: plan.endDate ?? \"\",\n      paymentLink: plan.paymentLink ?? \"\",");
fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);
