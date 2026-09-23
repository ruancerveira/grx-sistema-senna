# Barber Dash — Dashboard de Gestão para Barbearia

Protótipo completo e funcional de gestão de barbearia: agendamentos, financeiro, clientes,
planos, estoque de bebidas, auditoria e mensagens (WhatsApp em breve). Tema verde militar,
preto e branco.

## Stack

- **Next.js 16 (App Router)** + **React 19** + **TypeScript estrito**
- **Tailwind CSS v4** (tema custom `army`) + **Framer Motion** (animações spring)
- **Zustand** (estado global persistido) + **Zod** (validação de todos os formulários)
- **Recharts** (gráficos financeiros)
- **Supabase (Postgres)** — schema pronto em `supabase/schema.sql`

## Rodar localmente

```bash
npm install
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000). Use o botão **"Entrada rápida (Gerente)"**
na tela de login (login provisório — será substituído por Supabase Auth).

## Arquitetura

```
src/
├── app/
│   ├── login/               # Tela de login (quick login provisório)
│   └── (dashboard)/         # Shell com sidebar + guarda de sessão
│       ├── page.tsx         # Visão Geral (integra todas as abas)
│       ├── agendamentos/    # Agenda com CRUD e status
│       ├── financeiro/      # Receitas, gastos fixos/variáveis, lucros
│       ├── clientes/        # CRUD: nome, endereço, número, valor
│       ├── planos/          # Assinaturas mensais
│       ├── estoque/         # Bebidas: custo × venda, vendas atômicas
│       ├── auditoria/       # Trilha de todas as ações
│       └── mensagens/       # Placeholder WhatsApp Business oficial
├── components/
│   ├── ui/                  # Kit de UI (button, card, modal, fields…)
│   └── layout/              # Sidebar
└── lib/
    ├── types.ts             # Tipos de domínio (espelham o schema SQL)
    ├── store.ts             # Repositório local (Zustand + persist + auditoria)
    ├── finance.ts           # Cálculos financeiros puros
    ├── validation.ts        # Schemas Zod de todos os formulários
    ├── seed.ts              # Dados de demonstração
    └── supabase/client.ts   # Client Supabase (ativado por env)
```

**Como as telas se conversam:** todas as abas leem e escrevem no mesmo store. Concluir um
agendamento soma no Financeiro; vender uma bebida no Estoque decrementa o estoque, congela
custo/preço e entra no lucro do mês; toda mutação gera um registro na Auditoria.

## Deploy (Vercel + Supabase)

1. **Supabase**: crie um projeto Postgres e execute `supabase/schema.sql` no SQL Editor.
   O schema já vem normalizado (3NF), com índices, RLS e a função transacional
   `sell_product` (venda com lock pessimista de estoque).
2. **Vercel**: importe o repositório e configure as variáveis de ambiente:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. **Migração do repositório local → Supabase**: os tipos em `src/lib/types.ts` espelham
   as tabelas 1:1. Troque as actions de `src/lib/store.ts` por chamadas ao client de
   `src/lib/supabase/client.ts` (nenhuma tela precisa mudar).
4. **Auth definitivo**: ativar Supabase Auth (e-mail/senha) e substituir o quick login
   em `src/app/login/page.tsx`.

## Scripts

| Comando         | Descrição                       |
| --------------- | ------------------------------- |
| `npm run dev`   | Servidor de desenvolvimento     |
| `npm run build` | Build de produção               |
| `npm run start` | Servir o build de produção      |
| `npm run lint`  | ESLint                          |
