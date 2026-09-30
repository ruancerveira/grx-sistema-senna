## Resultado da Implementação: Rodada B e C (Serviços, Arquivamento de Clientes e Planos)

A implementação do Escopo das Rodadas B e C foi concluída com sucesso. Seguindo as regras do protocolo B2B rigoroso, implementamos todas as exigências sem regressões.

### O que foi alterado nesta rodada (Diff Lógico)
1. **Banco de Dados (Migration)**: Criada a migration `20261002000002_rodada_b_clients_services.sql` que aplica `ALTER TABLE public.services ADD COLUMN barber_id TEXT NOT NULL DEFAULT 'senna'` e `ALTER TABLE public.clients ADD COLUMN active BOOLEAN NOT NULL DEFAULT true`.
2. **Backend / API**:
   - `/api/staff/mutate/route.ts`: Serviços recebem a mesma trava do `createPlan`. Criação e edição de serviço por `barbeiro` agora força silenciosamente o `session.barberId`. Também mapeado e servido o endpoint para a nova mutação `archiveClient`.
   - `/api/staff/state/route.ts`: Serviços incluídos no filtro se a `session.role === 'barbeiro'`.
3. **Frontend B2B (Staff Dashboard)**:
   - `clientes/page.tsx`: A lista renderizada filtra logicamente `c.active !== false`. A modal de "Excluir" agora verifica `visitCount` indiretamente pelo número de agendamentos (`appointments`). Se o cliente possui agendamentos, a UI do botão passa a ser "Arquivar cliente", despachando `archiveClient` invés de exclusão direta.
4. **Portal do Cliente B2C**:
   - `customer-portal.tsx` & `booking-wizard.tsx`: Exibição de Planos restrita aos do barbeiro preferido escolhido (se possuir, senão mostra global) e exibição de Serviços (`activeServices` e `ServicePicker`) filtrada visualmente em tempo real baseada no `barberId` escolhido pelo cliente na seleção.

### Validação de Testes e Typescript (Evidência)
Os contratos de Typescript para `RawClient`, `RawService` e seus Mappers foram atualizados. Testes corrigidos para o mock da nova prop `active` e `barberId`.

**Resultado TSC:**
```bash
npx tsc --noEmit
# Saída vazia (Exit 0) - Zero falhas de tipagem.
```

**Resultado Testes Automatizados:**
```bash
npm run test -- --run
 ✓ src/lib/store.test.ts (3 tests) 6ms
 ✓ src/lib/notifications/phase7-notifications-axon.test.ts (4 tests) 4157ms
 Test Files  24 passed (24)
      Tests  119 passed (119)
   Start at  22:53:22
   Duration  5.69s 
```

Tudo pronto. Aguardando o seu sinal de aprovação para efetuar o commit definitivo da etapa e avançarmos para a Rodada D (Birthday App Features).
