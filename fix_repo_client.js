
const fs = require("fs");
let code = fs.readFileSync("src/lib/db/repo.ts", "utf8");

// update patchClient
code = code.replace(
  "plan_end_date: input.planEndDate ?? null,",
  "plan_end_date: input.planEndDate ?? null,\n      payment_method: input.paymentMethod ?? null,\n      fee_amount: input.feeAmount ?? null,\n      net_price: input.netPrice ?? null,"
);

// update insertClient (if exists)
code = code.replace(
  "plan_end_date: input.planEndDate ?? null,\n    })",
  "plan_end_date: input.planEndDate ?? null,\n      payment_method: input.paymentMethod ?? null,\n      fee_amount: input.feeAmount ?? null,\n      net_price: input.netPrice ?? null,\n    })"
);

fs.writeFileSync("src/lib/db/repo.ts", code);

