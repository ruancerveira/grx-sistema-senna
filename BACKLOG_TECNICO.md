# Backlog Técnico & Débitos de Arquitetura

## ⚠️ Domínio Products
- **sellProduct - Fallback de Estoque:** O caminho secundário de fallback (update direto do estoque via NodeJS) disparado quando a procedure `sell_product_stock` falha NÃO é seguro contra concorrência (Race Condition). Se a RPC falhar sob tráfego concorrente, dois processos podem ler o saldo positivo e atualizá-lo para negativo, burlando a trava de `fail(Estoque Insuficiente)`. Ação futura: Substituir o fallback local por um mecanismo robusto (ex: FOR UPDATE lock) ou eliminar o fallback.

## ⚠️ Domínio Core / Admin
- **Otimização de Disponibilidade do Restore (`restore_backup_replace`):** A proteção contra perda permanente de dados (Fase 4.1) foi atingida: a RPC roda num bloco transacional PL/pgSQL atômico, garantindo o Rollback se a carga falhar, o que impede a aniquilação acidental do banco. No entanto, o débito que restou é de *Disponibilidade*. A abordagem interna atual faz um `delete-then-insert`. Durante restores muito pesados, o banco mantém Lock nas 7 tabelas simultaneamente, o que bloqueará requisições de clientes, gerando downtime/timeouts enquanto a transação não commitar. **Ação futura:** Migrar de `delete-then-insert` para `stage-then-swap` (usando tabelas temporárias) para reduzir a janela de lock ao extremo.

## ✅ Domínio Appointments & Validation (RESOLVIDO na Fase 5.2)
- **Tipagem de `barberId` no `AppointmentInput`:** Resolvido. `barberId: z.string().optional()` adicionado nativamente ao `appointmentSchema` no `validation.ts` e cast `as { barberId?: string }` removido em `insertAppointment` e `bookPublic`.

## ⚠️ Domínio Auth
- **Teste de Adulteração de Token (staff-cookie):** Adicionar caso cobrindo adulteração do body mantendo MAC qualquer para documentar explicitamente que a proteção HMAC é bidirecional.

## ✅ Domínio Portal do Cliente & Multi-Barbeiro (RESOLVIDO)
- **Barbeiro Favorito & Agendamento Flexível:**
  - Coluna `preferred_barber_id` criada em `staging.clients`.
  - Seleção de barbeiro favorito implementada no formulário de login inicial do cliente.
  - Para clientes já identificados sem barbeiro definido, banner exclusivo exibido para escolha imediata, persistido no banco e localStorage, nunca mais reaparecendo após a seleção.
  - Seção "Barbeiro Favorito" adicionada nas configurações do perfil (`CustomerProfileModal`) permitindo alternar a qualquer momento.
  - Agenda padrão do agendamento (`BookingWizard`) pré-seleciona o barbeiro favorito automaticamente, mantendo o seletor `BarberPicker` livre para visualização e agendamento com qualquer outro profissional ativo.
## ⚠️ Domínio API & Tipagem
- **Tipagem de OccupancySlot em /api/staff/state:** Adicionar `barberId` explicitamente no tipo de `OccupancySlot` (ou equivalente) em `types.ts`, removendo o cast `(o as { barberId?: string })` em `/api/staff/state`.

