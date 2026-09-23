
import { useState } from "react";
import { Banknote, CreditCard, Smartphone, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import type { Client, Plan } from "@/lib/types";
import { useBarberStore } from "@/lib/store";
import { toast } from "react-hot-toast";

interface SellPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  plans: Plan[];
}

export function SellPlanModal({ isOpen, onClose, clients, plans }: SellPlanModalProps) {
  const [clientId, setClientId] = useState("");
  const [planId, setPlanId] = useState("");
  const [method, setMethod] = useState<string>("pix");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const sellPlan = useBarberStore((s) => s.sellPlan);

  const methods = [
    { id: "pix", label: "Pix", icon: Smartphone },
    { id: "debit", label: "D�bito", icon: CreditCard },
    { id: "credit", label: "Cr�dito", icon: CreditCard },
    { id: "cash", label: "Dinheiro", icon: Banknote },
  ];

  async function handleConfirm() {
    if (!clientId || !planId) {
      toast.error("Selecione o cliente e o plano.");
      return;
    }
    
    setIsSubmitting(true);
    const client = clients.find(c => c.id === clientId);
    if (!client) return;

    // Apenas vincula o plano, o Financeiro calcula dinamicamente baseado no paymentMethod salvo.
    const result = await sellPlan(clientId, planId, method);
    
    setIsSubmitting(false);
    
    if (result.ok) {
      toast.success("Plano vendido e vinculado ao cliente!");
      onClose();
      setClientId("");
      setPlanId("");
      setMethod("pix");
    } else {
      toast.error(result.error);
    }
  }

  return (
    <Modal title="Vender Plano Manual" open={isOpen} onClose={onClose}>
      <div className="space-y-5">
        <SelectField
          label="Selecionar Cliente"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
        >
          <option value="">Selecione um cliente...</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ""}</option>
          ))}
        </SelectField>

        <SelectField
          label="Selecionar Plano"
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
        >
          <option value="">Selecione o plano...</option>
          {plans.filter(p => p.active).map(p => (
            <option key={p.id} value={p.id}>{p.name} - R$ {p.price.toFixed(2)}/m�s</option>
          ))}
        </SelectField>

        <div>
          <label className="text-sm font-medium text-zinc-300 mb-2 block">
            Forma de Pagamento (calcula taxa)
          </label>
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
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button variant="primary" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Confirmar Venda
          </Button>
        </div>
      </div>
    </Modal>
  );
}

