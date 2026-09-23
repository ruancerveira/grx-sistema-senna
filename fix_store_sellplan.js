
const fs = require("fs");

// 1. store.ts
let store = fs.readFileSync("src/lib/store.ts", "utf8");
store = store.replace(
  "sellProduct: (productId: ID, quantity: number, paymentMethod?: string) => Promise<StoreResult>;",
  "sellProduct: (productId: ID, quantity: number, paymentMethod?: string) => Promise<StoreResult>;\n  sellPlan: (clientId: ID, planId: ID, paymentMethod: string) => Promise<StoreResult>;"
);
store = store.replace(
  "sellProduct: async (productId, quantity, paymentMethod) => {",
  `sellPlan: async (clientId, planId, paymentMethod) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.sellPlan(clientId, planId, paymentMethod),
            () => {}
          ).then(() => {
            get().pullStaffState(); // refresh tudo p garantir consistencia
            return { ok: true };
          });
        }
        return { ok: true };
      },\n\n      sellProduct: async (productId, quantity, paymentMethod) => {`
);
fs.writeFileSync("src/lib/store.ts", store);

// 2. store-remote.ts
let remote = fs.readFileSync("src/lib/store-remote.ts", "utf8");
remote = remote.replace(
  "sellProduct: async (productId: ID, quantity: number, paymentMethod?: string) =>",
  `sellPlan: async (clientId: ID, planId: ID, paymentMethod: string) =>
    exec({ op: "sellPlan", clientId, planId, paymentMethod }),\n  sellProduct: async (productId: ID, quantity: number, paymentMethod?: string) =>`
);
fs.writeFileSync("src/lib/store-remote.ts", remote);

// 3. SellPlanModal
let modal = fs.readFileSync("src/components/plans/sell-plan-modal.tsx", "utf8");
modal = modal.replace(
  "const updateClient = useBarberStore((s) => s.updateClient);",
  "const sellPlan = useBarberStore((s) => s.sellPlan);"
);
modal = modal.replace(
  `const result = await updateClient(clientId, {
      ...client,
      planId,
      paymentMethod: method,
    });`,
  `const result = await sellPlan(clientId, planId, method);`
);
fs.writeFileSync("src/components/plans/sell-plan-modal.tsx", modal);

