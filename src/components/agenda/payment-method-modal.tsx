import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (method: string) => void;
}

export function PaymentMethodModal({ isOpen, onClose, onConfirm }: PaymentMethodModalProps) {
  const [method, setMethod] = useState<string>("pix");

  const methods = [
    { id: "pix", label: "Pix", icon: Smartphone },
    { id: "debit", label: "Débito", icon: CreditCard },
    { id: "credit", label: "Crédito", icon: CreditCard },
    { id: "cash", label: "Dinheiro", icon: Banknote },
  ];

  return (
    <Modal title="Confirmar Pagamento" open={isOpen} onClose={onClose} maxWidth="max-w-sm">
      <div className="space-y-4">
        <p className="text-sm text-zinc-400">
          Selecione a forma de pagamento. A taxa correspondente será descontada automaticamente do valor líquido.
        </p>
        
        <div className="grid grid-cols-2 gap-3">
          {methods.map((m) => {
            const Icon = m.icon;
            const active = method === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-2 rounded-xl border p-4 transition-all",
                  active
                    ? "border-army-500 bg-army-500/10 text-army-400"
                    : "border-white/10 bg-[#0a0f0c] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                )}
              >
                <Icon className="h-6 w-6" />
                <span className="text-sm font-medium">{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => onConfirm(method)}>
            Confirmar e Concluir
          </Button>
        </div>
      </div>
    </Modal>
  );
}
