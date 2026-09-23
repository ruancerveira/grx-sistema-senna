"use client";

import { useEffect, useState, FormEvent } from "react";
import { Save, Loader2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "react-hot-toast";

type Module = "shop" | "plan" | "appointment";
type Method = "pix" | "debit" | "credit" | "cash";

interface PaymentFeeConfig {
  module: Module;
  method: Method;
  feePercentage: number;
}

export function SettingsFeesTab() {
  const [configs, setConfigs] = useState<PaymentFeeConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/staff/fees")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setConfigs(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const getFee = (module: Module, method: Method) => {
    return configs.find((c) => c.module === module && c.method === method)?.feePercentage || 0;
  };

  const updateFee = (module: Module, method: Method, val: string) => {
    const num = Math.max(0, Math.min(100, Number(val) || 0));
    setConfigs((prev) => {
      const filtered = prev.filter((c) => !(c.module === module && c.method === method));
      return [...filtered, { module, method, feePercentage: num }];
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/staff/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configs }),
      });
      if (!res.ok) throw new Error("Erro ao salvar taxas");
      toast.success("Taxas salvas com sucesso!");
    } catch (err) {
      toast.error("Falha ao salvar as taxas.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-zinc-500">Carregando taxas...</div>;
  }

  const modules: { id: Module; label: string; desc: string }[] = [
    { id: "shop", label: "Senna Shop", desc: "Taxas aplicadas na venda de produtos do estoque." },
    { id: "appointment", label: "Agendamentos (Avulsos)", desc: "Taxas aplicadas ao concluir cortes e serviços na agenda." },
    { id: "plan", label: "Planos", desc: "Taxas aplicadas ao registrar pagamentos manuais de planos." },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="rounded-xl border border-army-500/20 bg-army-500/5 p-4 text-sm text-army-200/90 flex gap-3">
        <Info className="h-5 w-5 shrink-0" />
        <p>
          Configure as taxas cobradas pelo seu Gateway/Maquininha. O sistema usará esses valores para calcular 
          automaticamente o <strong>Valor Líquido</strong> que entra no seu caixa (Corte Automático da Taxa).
        </p>
      </div>
      
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((mod) => (
          <div key={mod.id} className="rounded-2xl border border-white/10 bg-[#080c09] p-5">
            <h3 className="text-base font-semibold text-white">{mod.label}</h3>
            <p className="text-xs text-zinc-400 mb-5">{mod.desc}</p>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300">Pix (%)</label>
                <input 
                  type="number" step="0.01" min="0" max="100"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none"
                  value={getFee(mod.id, "pix")}
                  onChange={(e) => updateFee(mod.id, "pix", e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300">Débito (%)</label>
                <input 
                  type="number" step="0.01" min="0" max="100"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none"
                  value={getFee(mod.id, "debit")}
                  onChange={(e) => updateFee(mod.id, "debit", e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300">Crédito (%)</label>
                <input 
                  type="number" step="0.01" min="0" max="100"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none"
                  value={getFee(mod.id, "credit")}
                  onChange={(e) => updateFee(mod.id, "credit", e.target.value)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-4">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {saving ? "Salvando..." : "Salvar Configurações"}
        </Button>
      </div>
    </form>
  );
}
