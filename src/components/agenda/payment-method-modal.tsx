"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Banknote, CreditCard, Smartphone, Plus, Trash2, Package } from "lucide-react";
import { cn, formatBRL } from "@/lib/utils";
import { useBarberStore } from "@/lib/store";
import type { CheckoutProductItem } from "@/lib/types";

interface PaymentMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (method: string, products?: CheckoutProductItem[]) => void;
  appointmentPrice?: number;
  clientName?: string;
  serviceName?: string;
}

export function PaymentMethodModal({
  isOpen,
  onClose,
  onConfirm,
  appointmentPrice = 0,
  clientName,
  serviceName,
}: PaymentMethodModalProps) {
  const [method, setMethod] = useState<string>("pix");
  const [selectedItems, setSelectedItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");

  const products = useBarberStore((s) => s.products);
  const activeProducts = products.filter((p) => p.active && p.stock > 0);

  const methods = [
    { id: "pix", label: "Pix", icon: Smartphone },
    { id: "debit", label: "Débito", icon: CreditCard },
    { id: "credit", label: "Crédito", icon: CreditCard },
    { id: "cash", label: "Dinheiro", icon: Banknote },
  ];

  function handleAddProduct() {
    if (!selectedProductId) return;
    const existing = selectedItems.find((item) => item.productId === selectedProductId);
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;

    if (existing) {
      if (existing.quantity < prod.stock) {
        setSelectedItems(
          selectedItems.map((item) =>
            item.productId === selectedProductId
              ? { ...item, quantity: item.quantity + 1 }
              : item,
          ),
        );
      }
    } else {
      setSelectedItems([...selectedItems, { productId: selectedProductId, quantity: 1 }]);
    }
    setSelectedProductId("");
  }

  function handleUpdateQuantity(productId: string, delta: number) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    setSelectedItems(
      selectedItems
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > prod.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter((item): item is { productId: string; quantity: number } => item !== null),
    );
  }

  function handleRemoveItem(productId: string) {
    setSelectedItems(selectedItems.filter((item) => item.productId !== productId));
  }

  const productsTotal = selectedItems.reduce((sum, item) => {
    const p = products.find((prod) => prod.id === item.productId);
    return sum + (p ? p.salePrice * item.quantity : 0);
  }, 0);

  const grandTotal = appointmentPrice + productsTotal;

  function handleConfirm() {
    onConfirm(method, selectedItems.length > 0 ? selectedItems : undefined);
    setSelectedItems([]);
    setSelectedProductId("");
  }

  function handleClose() {
    setSelectedItems([]);
    setSelectedProductId("");
    onClose();
  }

  return (
    <Modal title="Concluir Atendimento & Checkout" open={isOpen} onClose={handleClose} maxWidth="max-w-md">
      <div className="space-y-4">
        {/* Resumo do Atendimento */}
        <div className="rounded-xl border border-white/10 bg-[#0b0f14] p-3 text-xs space-y-1">
          <div className="flex justify-between items-center text-zinc-300">
            <span className="font-semibold text-white">{clientName ?? "Cliente"}</span>
            <span className="font-mono text-army-300 font-bold">{formatBRL(appointmentPrice)}</span>
          </div>
          {serviceName && <p className="text-zinc-500">{serviceName}</p>}
        </div>

        {/* Seletor de Produtos Consumidos no Atendimento */}
        <div className="space-y-2 border-t border-white/5 pt-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-army-400" />
              Adicionar Produtos da Loja (Opcional)
            </label>
          </div>

          <div className="flex gap-2">
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-white focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
            >
              <option value="">Selecione um produto do estoque...</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatBRL(p.salePrice)} ({p.stock} un disponíveis)
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedProductId}
              onClick={handleAddProduct}
              className="shrink-0 text-xs px-2.5"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Adicionar
            </Button>
          </div>

          {/* Lista de Produtos Selecionados */}
          {selectedItems.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto rounded-lg border border-white/5 bg-zinc-950/40 p-2">
              {selectedItems.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                if (!prod) return null;
                const itemTotal = prod.salePrice * item.quantity;

                return (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between rounded-md bg-white/[0.03] px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-white truncate">{prod.name}</p>
                      <p className="text-[10px] text-zinc-500">
                        {formatBRL(prod.salePrice)} un · Subtotal:{" "}
                        <span className="font-mono text-zinc-300">{formatBRL(itemTotal)}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateQuantity(item.productId, -1)}
                        className="h-5 w-5 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 flex items-center justify-center font-bold text-xs"
                      >
                        -
                      </button>
                      <span className="font-mono text-xs w-4 text-center text-white">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={item.quantity >= prod.stock}
                        onClick={() => handleUpdateQuantity(item.productId, 1)}
                        className="h-5 w-5 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-40 flex items-center justify-center font-bold text-xs"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.productId)}
                        className="ml-1 text-zinc-500 hover:text-rose-400 p-0.5"
                        title="Remover"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Total Consolidado */}
        <div className="rounded-xl border border-army-500/30 bg-army-950/20 p-3 text-xs flex justify-between items-center">
          <span className="text-zinc-300 font-medium">Total a Liquidar:</span>
          <span className="text-base font-black font-mono text-army-300">{formatBRL(grandTotal)}</span>
        </div>

        {/* Seletor de Forma de Pagamento */}
        <div className="space-y-2 border-t border-white/5 pt-3">
          <label className="text-xs font-semibold text-zinc-300">Forma de Pagamento</label>
          <div className="grid grid-cols-2 gap-2">
            {methods.map((m) => {
              const Icon = m.icon;
              const active = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border p-2.5 transition-all",
                    active
                      ? "border-army-500 bg-army-500/15 text-army-300 font-semibold shadow-sm"
                      : "border-white/10 bg-[#0a0f0c] text-zinc-400 hover:border-white/20 hover:text-zinc-200",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-xs">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-white/5">
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Cancelar
          </Button>
          <Button variant="primary" size="sm" onClick={handleConfirm} className="bg-emerald-600 hover:bg-emerald-500 text-white">
            Confirmar e Liquidar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
