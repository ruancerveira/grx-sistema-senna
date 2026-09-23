
const fs = require("fs");
let code = fs.readFileSync("src/lib/finance.ts", "utf8");

// We find this block:
// const price = client.defaultPrice > 0 ? client.defaultPrice : (activePlanPrices.get(client.planId) ?? 0);
// return sum + price;

code = code.replace(
  "const price = client.defaultPrice > 0 ? client.defaultPrice : (activePlanPrices.get(client.planId) ?? 0);\n      return sum + price;",
  "const price = client.netPrice != null ? client.netPrice : (client.defaultPrice > 0 ? client.defaultPrice : (activePlanPrices.get(client.planId) ?? 0));\n      return sum + price;"
);

fs.writeFileSync("src/lib/finance.ts", code);

