import { config } from 'dotenv';
import path from 'path';
config({ path: path.resolve(__dirname, '.env.staging') });
console.log('Vitest loaded .env.staging');
