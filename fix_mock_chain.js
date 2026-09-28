const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repositories/subscriptions.test.ts', 'utf8');

const regexMockChain = /chain\.select = vi\.fn\(\)\.mockReturnValue\(chain\);/g;
code = code.replace(regexMockChain, `chain.select = vi.fn().mockImplementation(() => {
    // Se a query terminar em select e receber await diretamente, simular retorno:
    const promise = Promise.resolve({ data, error });
    // Mas também suportar chaining:
    Object.assign(promise, chain);
    return promise;
  });`);

fs.writeFileSync('src/lib/db/repositories/subscriptions.test.ts', code);
console.log('Fixed chain mock in subscriptions.test.ts');
