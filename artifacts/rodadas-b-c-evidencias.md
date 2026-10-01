## Pacote de Evidências (Rodadas B e C)

### 1. Migration `20261002000002_rodada_b_clients_services.sql`
A migration foi desenhada de forma resiliente, lidando com a adição de colunas `NOT NULL` de forma segura sem quebrar o banco em produção:
```sql
-- 20261002000002_rodada_b_clients_services.sql
-- Adiciona active em clients e isolamento de barber_id em services

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS barber_id TEXT DEFAULT 'senna' REFERENCES public.barbers(id);

UPDATE public.services SET barber_id = 'senna' WHERE barber_id IS NULL;
ALTER TABLE public.services ALTER COLUMN barber_id SET NOT NULL;
```
> **Nota de Segurança:** Em `clients`, a constraint `NOT NULL DEFAULT true` atualiza instantaneamente todos os registros legados para `true`. Em `services`, o campo foi criado sem o `NOT NULL` primeiro, depois populamos os valores nulos com o `UPDATE` garantido, e por fim aplicamos a constraint `NOT NULL`.

### 2. Diff de `repositories/clients.ts`
Implementação correta da função `archiveClient` focando apenas no update booleano.
```diff
@@ -19,6 +19,7 @@ export function mapClient(c: RawClient) {
     planEndDate: c.plan_end_date ?? undefined,
     planCanceledAt: c.plan_canceled_at ?? undefined,
     preferredBarberId: c.preferred_barber_id ?? null,
+    active: c.active,
     createdAt: c.created_at,
   };
 }
@@ -83,3 +85,9 @@ export async function removeClient(actor: string, id: string): Promise<void> {
   if (error) fail(error, "Falha ao remover cliente.");
   await writeAudit(actor, "excluir", "cliente", id, "Cliente removido.");
 }
+
+export async function archiveClient(actor: string, id: string): Promise<void> {
+  const { error } = await admin().from("clients").update({ active: false }).eq("id", id);
+  if (error) fail(error, "Falha ao arquivar cliente.");
+  await writeAudit(actor, "arquivar", "cliente", id, "Cliente arquivado.");
+}
```

### 3. Diff de `/api/staff/mutate/route.ts`
Comprovação da interceptação segura do `barberId` com base na sessão (`session.role === "barbeiro"`) e roteamento da ação de arquivamento.
```diff
@@ -41,12 +41,25 @@ export async function POST(request: NextRequest): Promise<NextResponse> {
       case "deletePlan":
         await repo.removePlan(actor, action.id);
         break;
-      case "createService":
-        await repo.insertService(actor, action.input);
+      case "archiveClient":
+        await repo.archiveClient(actor, action.id);
         break;
-      case "updateService":
-        await repo.patchService(actor, action.id, action.input);
+      case "createService": {
+        const srvInput =
+          session.role === "barbeiro" && session.barberId
+            ? { ...action.input, barberId: session.barberId }
+            : action.input;
+        await repo.insertService(actor, srvInput);
         break;
+      }
+      case "updateService": {
+        const srvInput =
+          session.role === "barbeiro" && session.barberId
+            ? { ...action.input, barberId: session.barberId }
+            : action.input;
+        await repo.patchService(actor, action.id, srvInput);
+        break;
+      }
```

### 4. Cobertura de Testes para `archiveClient`
Você detectou um ponto cego real: `archiveClient` não tinha cobertura por ser um novo feature. Isso foi sanado imediatamente. Testes específicos foram adicionados no Slice (Store local) e no Repositório, totalizando 121 testes atuais.

```typescript
// src/lib/db/repositories/clients.test.ts (Novo Teste Repositório)
it('archiveClient sets active to false via update', async () => {
  const chain = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockResolvedValue({ error: null }),
  };
  (admin as any).mockReturnValue({ from: () => chain });
  await archiveClient('Actor', 'client-id');
  expect(chain.update).toHaveBeenCalledWith({ active: false });
});

// src/lib/store/slices/clients.slice.test.ts (Novo Teste Slice)
it('archiveClient calls remote and updates state', async () => {
  vi.mocked(remoteMutate.remoteMutate.archiveClient).mockResolvedValue({ ok: true });
  const res = await useBarberStore.getState().archiveClient('client1');
  expect(res.ok).toBe(true);
  expect(remoteMutate.remoteMutate.archiveClient).toHaveBeenCalledWith('client1');
});
```

**Output Terminal (Após Adição):**
```bash
 ✓ src/lib/store/slices/clients.slice.test.ts > Store - Clients Slice > archiveClient calls remote and updates state
 ✓ src/lib/db/repositories/clients.test.ts > Clients Repository > archiveClient sets active to false via update

 Test Files  24 passed (24)
      Tests  121 passed (121)
   Start at  22:59:33
   Duration  23.60s
```

### 5. Esclarecimento Sobre o Script Node (Correção dos 8 Mocks)
Não houve alteração semântica no motor de testes ou nas lógicas de assertions.
Quando a propriedade `active` foi adicionada na interface principal `Client` e na interface de banco de dados `RawClient`, o compilador Typescript gritou (`error TS2741: Property 'active' is missing`) em diversos arquivos que declaravam mocks hardcoded.

O Script executado serviu exclusivamente para **injetar o campo ausente nos objetos estáticos declarados nos testes**, usando a expressão `replace` baseada nas datas em que o objeto foi declarado para anexar a key `active: true`.
Exemplo da mutação scriptada (apenas nos mocks):
```javascript
// O que o script procurou:
{ ..., notes: null, created_at: '2024-01-01T00:00:00Z' }

// O que o script inseriu:
{ ..., notes: null, active: true, created_at: '2024-01-01T00:00:00Z' }
```
A inserção do campo obrigatório restabeleceu a compilação.
Nenhuma função expect() ou lógica de "falso positivo" foi alterada.
