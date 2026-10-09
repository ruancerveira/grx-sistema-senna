const fs = require("fs");
let code = fs.readFileSync("src/lib/db/mappers.ts", "utf8");
code = code.replace(/customPrice: asBool\(row\.custom_price\),\s*startDate: asNullableString\(row\.start_date\),\s*endDate: asNullableString\(row\.end_date\),/, "customPrice: asBool(row.custom_price),\n      startDate: asNullableString(row.start_date),\n      endDate: asNullableString(row.end_date),\n      paymentLink: asNullableString(row.payment_link),");
fs.writeFileSync("src/lib/db/mappers.ts", code);
