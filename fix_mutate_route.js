
const fs = require("fs");
let code = fs.readFileSync("src/app/api/staff/mutate/route.ts", "utf8");

// import
code = code.replace("sellProduct,", "sellProduct,\n  sellPlan,");

// schema
code = code.replace(
  "z.object({ op: z.literal(\"createExpense\"),",
  `z.object({
    op: z.literal("sellPlan"),
    clientId: z.string().min(1),
    planId: z.string().min(1),
    paymentMethod: z.string().min(1),
  }),\n  z.object({ op: z.literal("createExpense"),`
);

// handler
code = code.replace(
  "case \"createExpense\": {",
  `case "sellPlan": {
      const sold = await sellPlan(actor, action.clientId, action.planId, action.paymentMethod);
      if (!sold.ok) throw new DbError(sold.error, 409);
      return;
    }\n    case "createExpense": {`
);

fs.writeFileSync("src/app/api/staff/mutate/route.ts", code);

