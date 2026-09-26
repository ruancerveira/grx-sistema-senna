import { config } from 'dotenv';
config({ path: '.env.local' });
import { loadSnapshot } from './src/lib/db/repo';
import { staffSnapshotSchema } from './src/lib/store-remote';

async function test() {
  const snapshot = await loadSnapshot(false);
  // simulate JSON serialization/deserialization
  const jsonStr = JSON.stringify(snapshot);
  const jsonParsed = JSON.parse(jsonStr);
  const result = staffSnapshotSchema.safeParse(jsonParsed);
  if (!result.success) {
    console.error('Zod errors:', JSON.stringify(result.error.issues, null, 2));
  } else {
    console.log('SUCCESS');
  }
}
test();
