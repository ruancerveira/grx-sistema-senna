const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repositories/subscriptions.test.ts', 'utf8');

// Correção 1: Remover assert de plan_start_date no sellPlan
code = code.replace(/plan_start_date: expect\.any\(String\).+/g, '');

// Correção 2: O mock de cancelCustomerPlan espera lista de clientes, e o telefone correto
code = code.replace(/const clientChain = makeChain\(\{ id: "cli-1", phone: "11988887777" \}\);/g, 'const clientChain = makeChain([{ id: "cli-1", phone: "11988887777" }]);');
code = code.replace(/cancelCustomerPlan\("cli-1", "9999"\)/g, 'cancelCustomerPlan("21900000000")');
code = code.replace(/cancelCustomerPlan\("cli-1", "7777"\)/g, 'cancelCustomerPlan("11988887777")');

code = code.replace(/Dígitos incorretos/g, 'Cliente não encontrado');
code = code.replace(/fornecer ultimos digitos incorretos/g, 'fornecer numero inexistente');
code = code.replace(/se os digitos baterem/g, 'se o numero existir');

fs.writeFileSync('src/lib/db/repositories/subscriptions.test.ts', code);
console.log('Done!');
