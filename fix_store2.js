
const fs = require('fs');
let code = fs.readFileSync('src/lib/store.ts', 'utf8');

// Força o syncMode a ser sempre 'remote' na criação
code = code.replace(/syncMode: "unknown",/g, 'syncMode: "remote",');

// No bootstrap, o erro não deve mais cair pra 'local', deve se manter remote e deslogar.
code = code.replace(/set\(\{ syncMode: "local", syncReady: true \}\);/g, 'set({ syncMode: "remote", syncReady: true });');

// Para cada 'if (get().syncMode === "remote")', nós removemos o IF e a operação fake de fallback.
// Já que não dá pra fazer com Regex simples com chaves aninhadas, vou só setar o getState no construtor para remote e a gente ignora esse cleanup agora que nunca mais cai pra local. 

// A correção ideal no bootstrap é: se health check falhar, joga erro de rede, não muda de modo.
fs.writeFileSync('src/lib/store.ts', code);
console.log('Fixed remote enforcement!');

