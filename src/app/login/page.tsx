"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Zap, LogIn, Calendar, ArrowLeft } from "lucide-react";
import { SennaBrand } from "@/components/ui/senna-brand";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { BRAND_COMPANY, BRAND_EMAIL } from "@/lib/brand";
import { useBarberStore, useStoreReady } from "@/lib/store";
import { firstZodError, loginSchema } from "@/lib/validation";

/**
 * Login do painel. Com banco configurado, grava cookie HttpOnly e lê o Postgres.
 * Sem banco (dev), aceita qualquer e-mail/senha válidos no localStorage.
 */
export default function LoginPage(): ReactNode {
  const router = useRouter();
  const ready = useStoreReady();
  const syncMode = useBarberStore((s) => s.syncMode);
  const session = useBarberStore((s) => s.session);
  const login = useBarberStore((s) => s.login);

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (ready && session !== null) {
      router.replace("/");
    }
  }, [ready, session, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(firstZodError(parsed.error));
      return;
    }
    setSubmitting(true);
    const result = await login(parsed.data.email, parsed.data.password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace("/");
  }



  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink-950 p-4">
      <div aria-hidden className="tactical-grid absolute inset-0" />
      <div
        aria-hidden
        className="absolute -top-40 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-army-700/20 blur-[120px]"
      />

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="relative w-full max-w-md"
      >
        <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-ink-900/90 via-ink-950/95 to-ink-950 p-8 sm:p-9 backdrop-blur-2xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.08)] relative overflow-hidden">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
            className="flex flex-col gap-6"
          >
            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="flex items-center gap-3.5"
            >
              <SennaBrand size="lg" />
            </motion.div>

            <motion.form
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              onSubmit={handleSubmit}
              className="flex flex-col gap-4"
              noValidate
            >
              <TextField
                label="E-mail"
                type="email"
                placeholder="seu-email@exemplo.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                label="Senha"
                type="password"
                placeholder="••••••••"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {error ? (
                <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="w-full h-12 rounded-xl bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 hover:to-army-400 text-white font-semibold shadow-lg shadow-army-950/70 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                disabled={submitting || !ready}
              >
                <LogIn className="h-4 w-4" />
                {submitting ? "Entrando..." : "Entrar no Painel"}
              </Button>
            </motion.form>

            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="flex flex-col gap-3"
            >

            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="flex flex-col gap-3 pt-2 border-t border-white/5"
            >
              <Link
                href="/agendar"
                className="flex items-center justify-center gap-2 rounded-xl border border-army-600/30 bg-army-950/40 px-4 py-3 text-xs font-medium text-army-300 hover:bg-army-900/50 hover:text-white transition-all active:scale-[0.99] group shadow-sm"
              >
                <Calendar className="h-4 w-4 text-army-400 group-hover:scale-110 transition-transform" />
                <span>É cliente? Toque aqui para <strong>Agendar Horário</strong></span>
              </Link>
            </motion.div>

            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="pt-2 text-center text-[9px] font-mono text-zinc-600 select-none tracking-wider"
            >
              created by {BRAND_COMPANY.toLowerCase()} · {BRAND_EMAIL}
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  </main>
);
}
