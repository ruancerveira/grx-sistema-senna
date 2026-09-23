import fs from 'fs';
import { execSync } from 'child_process';

const env = fs.readFileSync('.env.local', 'utf8');
const match = env.match(/^VERCEL_TOKEN=[']?([^'\r\n]+)/m);

if (!match) {
  console.error('VERCEL_TOKEN nao encontrado no .env.local');
  process.exit(1);
}

const token = match[1];

import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const patchPath = path.resolve(__dirname, 'dns-patch.cjs').replace(/\\/g, '/');

const envVars = {
  ...process.env,
  NODE_OPTIONS: `--require "${patchPath}"`
};

try {
  console.log('--- Verificando credenciais Vercel ---');
  const whoami = execSync('npx vercel@latest whoami --token ' + token, {
    encoding: 'utf8',
    stdio: 'pipe',
    env: envVars
  });
  console.log(whoami.trim());

  console.log('\n--- Executando Vercel Deploy em Producao ---');
  execSync('npx vercel@latest --prod --yes --token ' + token, {
    stdio: 'inherit',
    env: envVars
  });
  console.log('\n✅ Deploy finalizado com sucesso!');
} catch (error) {
 console.error('\n❌ Erro durante o deploy:', error.message);
 if (error.stdout) console.log(error.stdout.toString());
 if (error.stderr) console.error(error.stderr.toString());
 process.exit(1);
}
