@AGENTS.md

## REGRAS INVIOLÁVEIS

1. NUNCA editar arquivos de produção via regex, fs.readFileSync + replace, ou qualquer script de patch. Toda edição é direta e verificada, bloco por bloco.

2. NUNCA rodar testes automatizados, scripts E2E ou agentes de navegação apontando para .env.local se ele usar banco de produção. Testes sempre usam .env.staging.

3. NUNCA rodar migration em produção sem:
   a) Backup confirmado
   b) Migration testada no staging com dados reais
   c) Horário de baixo movimento (sem agendamentos sendo criados)

4. NUNCA marcar uma fase como "liquidada" sem output real de testes (npm run test --run, não descrição narrativa).

5. Qualquer função nova ou movida precisa de pelo menos 1 teste de caracterização antes do swap.
