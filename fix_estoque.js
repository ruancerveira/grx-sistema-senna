
const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/estoque/page.tsx", "utf8");

// 1
code = code.replace(
  "import { Modal } from \"@/components/ui/modal\";",
  "import { Modal } from \"@/components/ui/modal\";\nimport { PaymentMethodModal } from \"@/components/agenda/payment-method-modal\";"
);

// 2
code = code.replace(
  "const [sellingId, setSellingId] = useState<string | null>(null);",
  "const [sellingId, setSellingId] = useState<string | null>(null);\n  const [paymentModalShopId, setPaymentModalShopId] = useState<string | null>(null);"
);

// 3. handleSell was modified to just open modal
const handleSell = `  async function handleSell(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSelling) return;
    setSellError(null);
    if (sellingId === null) return;
    const parsed = saleSchema.safeParse({ quantity: Number(sellQuantity) });
    if (!parsed.success) {
      setSellError(parsed.error.errors[0].message);
      return;
    }
    setPaymentModalShopId(sellingId);
  }

  async function handleConfirmSell(method: string) {
    if (!paymentModalShopId) return;
    const qty = Number(sellQuantity);
    setIsSelling(true);
    const result = await sellProduct(paymentModalShopId, qty, method);
    setIsSelling(false);
    if (result.ok) {
      setPaymentModalShopId(null);
      setSellingId(null);
      setSellQuantity("1");
      setToastMessage("Venda realizada com sucesso.");
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      setSellError(result.error);
    }
  }`;

const oldHandleSell = `  async function handleSell(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSelling) return;
    setSellError(null);
    if (sellingId === null) return;
    const parsed = saleSchema.safeParse({ quantity: Number(sellQuantity) });
    if (!parsed.success) {
      setSellError(parsed.error.errors[0].message);
      return;
    }
    setIsSelling(true);
    const result = await sellProduct(sellingId, parsed.data.quantity);
    setIsSelling(false);
    if (result.ok) {
      setSellingId(null);
      setSellQuantity("1");
      setToastMessage("Venda realizada com sucesso.");
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      setSellError(result.error);
    }
  }`;

code = code.replace(oldHandleSell, handleSell);

// 4. Inject Modal
const modalJsx = `      <PaymentMethodModal
        isOpen={paymentModalShopId !== null}
        onClose={() => setPaymentModalShopId(null)}
        onConfirm={handleConfirmSell}
      />`;

code = code.replace(
  "<Modal\n        title=\"Vender produto\"",
  modalJsx + "\n      <Modal\n        title=\"Vender produto\""
);

fs.writeFileSync("src/app/(dashboard)/estoque/page.tsx", code);

