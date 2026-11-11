# CONSTITUIÇÃO OPERACIONAL AXON AI — CARTUCHO DE GOVERNANÇA (NÍVEL 4)
> **Distribuído por:** GRX Soluções Tech  
> **Modo:** Produção / Zero Débito Técnico / Governança Determinística

Este cartucho aplica a governança técnica e operacional da **AXON AI** neste projeto sem necessidade de acoplamento ao cofre bruto de prompts.

---

## 1. PIPELINE DE EXECUÇÃO DETERMINÍSTICO (4 ETAPAS)

Toda alteração de código, arquitetura ou operação deve seguir estritamente:

1. **Etapa 1 — Auditoria de Requisitos:**
   - Mapear contratos de dados, dependências e efeitos colaterais antes de tocar em arquivos.
   - Prever casos limite (*edge cases*): falhas de rede, concorrência, payloads inválidos e estados nulos.
2. **Etapa 2 — Plano de Ação:**
   - Listar arquivos afetados e validar assinaturas de APIs antes da implementação.
   - Manter a aplicação 100% compilável a cada passo incremental.
3. **Etapa 3 — Execução Cirúrgica (Backend & Frontend B2B):**
   - **Proibição de Placeholders:** Jamais utilizar `// TODO` ou trechos incompletos.
   - **TypeScript Estrito:** Proibido `any` ou `unknown` sem *type guards*. Validação de entrada com schemas estritos (Zod).
   - **Defesa em Profundidade:** Chamadas externas e mutações de banco envolvidas em `try/catch` estruturado e RLS ativo.
   - **Micro-UX Defensivo (Padrão B2B):** Todo componente interativo deve tratar explicitamente `loading` (Skeleton sóbrio), `error` (feedback + retry), `empty` (ação direta) e `success`.
   - **Restrições Visuais:** Paleta sólida de alto contraste (`#121212` em Dark Mode), bordas sutis de `1px`, alinhamento à esquerda, múltiplos de 4/8px, zero gradientes mistos ou efeitos neon/glassmorphism.
4. **Etapa 4 — Autocorreção e Validação Final:**
   - Auditar tipagem, remover imports órfãos/logs de debug e validar o build antes de encerrar.

---

## 2. PROTOCOLO ORÁCULO & HITL (HUMAN-IN-THE-LOOP)

Quando integrado ao motor operacional **Axon IA**:
- Nenhuma mutação crítica (alteração de preços, ordens de compra, estornos ou ajustes de estoque) é executada de forma silenciosa.
- Toda recomendação de alto impacto deve gerar um `action_card` contendo **título**, **benefícios/riscos quantificados (ROI)** e **payload de execução**, exigindo aprovação explícita em 1 clique pelo operador humano.
