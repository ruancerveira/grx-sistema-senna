const fs = require("fs");
let code = fs.readFileSync("src/lib/agenda/occupancy.ts", "utf8");
code = code.replace(/barberId\?: string;/g, "barberId?: string | null;");
fs.writeFileSync("src/lib/agenda/occupancy.ts", code);
