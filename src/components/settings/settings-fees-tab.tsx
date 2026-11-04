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
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/staff/fees")
      .then((r) => r.json())
      .then((data: PaymentFeeConfig[] | { error: string }) => {
        if (Array.isArray(data)) {
          const map: Record<string, string> = {};
          for (const item of data) {
            map[`${item.module}_${item.method}`] = String(item.feePercentage);
          }
          setFeeInputs(map);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const getInputValue = (module: Module, method: Method): string => {
    return feeInputs[`${module}_${method}`] ?? "0";
  };

  const handleInputChange = (module: Module, method: Method, val: string) => {
    setFeeInputs((prev) => ({
      ...prev,
      [`${module}_${method}`]: val,
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const modules: Module[] = ["shop", "appointment", "plan"];
      const methods: Method[] = ["pix", "debit", "credit"];
      const configs: PaymentFeeConfig[] = [];

      for (const mod of modules) {
        for (const met of methods) {
          const raw = feeInputs[`${mod}_${met}`] ?? "0";
          const parsed = Math.max(0, Math.min(100, parseFloat(raw.replace(",", ".")) || 0));
          configs.push({
            module: mod,
            method: met,
            feePercentage: Math.round(parsed * 100) / 100,
          });
        }
      }

      const res = await fetch("/api/staff/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configs }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Erro ao salvar taxas");
      }

      // Sincroniza estado limpo
      const updatedMap: Record<string, string> = {};
      for (const item of configs) {
        updatedMap[`${item.module}_${item.method}`] = String(item.feePercentage);
      }
      setFeeInputs(updatedMap);

      toast.success("Taxas de pagamento salvas com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Falha ao salvar as taxas.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-zinc-500">Carregando taxas...</div>;
  }

  const modules: { id: Module; label: string; desc: string }[] = [
    { id: "shop", label: "Loja / Produtos", desc: "Taxas aplicadas na venda de produtos do estoque." },
    { id: "appointment", label: "Agendamentos (Avulsos)", desc: "Taxas aplicadas ao concluir cortes e serviços na agenda." },
    { id: "plan", label: "Planos", desc: "Taxas aplicadas ao registrar pagamentos de planos." },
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
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none text-right font-mono"
                  value={getInputValue(mod.id, "pix")}
                  onChange={(e) => handleInputChange(mod.id, "pix", e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300">Débito (%)</label>
                <input 
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none text-right font-mono"
                  value={getInputValue(mod.id, "debit")}
                  onChange={(e) => handleInputChange(mod.id, "debit", e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300">Crédito (%)</label>
                <input 
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="w-24 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-army-500 focus:outline-none text-right font-mono"
                  value={getInputValue(mod.id, "credit")}
                  onChange={(e) => handleInputChange(mod.id, "credit", e.target.value)}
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
