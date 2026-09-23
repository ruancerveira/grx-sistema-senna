
const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/agendamentos/page.tsx", "utf8");

// 1
code = code.replace(
  "import { AgendaClosureModal }",
  "import { PaymentMethodModal } from \"@/components/agenda/payment-method-modal\";\nimport { AgendaClosureModal }"
);

// 2
code = code.replace(
  "const [completingId, setCompletingId] = useState<string | null>(null);",
  "const [completingId, setCompletingId] = useState<string | null>(null);\n  const [paymentModalApptId, setPaymentModalApptId] = useState<string | null>(null);"
);

// 3
const oldRegex = /async function handleComplete[\s\S]*?}\n  }/;
const newHandleComplete = `  function initiateComplete(id: string) {
    setPaymentModalApptId(id);
  }

  async function handleConfirmComplete(method: string): Promise<void> {
    if (!paymentModalApptId) return;
    const id = paymentModalApptId;
    setPaymentModalApptId(null);
    setCompletingId(id);
    setActionError(null);
    const result = await setAppointmentStatus(id, "concluido", method);
    setCompletingId(null);
    if (result.ok) {
      setToastMessage("Agendamento marcado como concluído.");
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      setActionError(result.error);
    }
  }`;

code = code.replace(/async function handleComplete[\s\S]*?}\n  }/, newHandleComplete);
// Wait, the regex might be too strict, let me just replace the exact text.
const textToReplace = `  async function handleComplete(id: string): Promise<void> {
    setCompletingId(id);
    setActionError(null);
    const result = await setAppointmentStatus(id, "concluido");
    setCompletingId(null);
    if (result.ok) {
      setToastMessage("Agendamento marcado como concluído.");
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      setActionError(result.error);
    }
  }`;
code = code.replace(textToReplace, newHandleComplete);

// 4
code = code.replace(
  `onComplete={(id) => {
            void handleComplete(id);
          }}`,
  `onComplete={initiateComplete}`
);

// 5
const modalJsx = `      <PaymentMethodModal
        isOpen={paymentModalApptId !== null}
        onClose={() => setPaymentModalApptId(null)}
        onConfirm={handleConfirmComplete}
      />`;

code = code.replace(
  "<AgendaClosureModal",
  modalJsx + "\n      <AgendaClosureModal"
);

fs.writeFileSync("src/app/(dashboard)/agendamentos/page.tsx", code);

