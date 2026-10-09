const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");
if (!code.includes("getMercadoPagoLink")) {
  code = code.replace(
    /import \{ useBarberStore \} from "@\/lib\/store";/,
    "import { getMercadoPagoLink } from \"@/lib/mercadopago/plan-links\";\nimport { useBarberStore } from \"@/lib/store\";"
  );
}
fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);
