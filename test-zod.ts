import { config } from 'dotenv';
config({ path: '.env.local' });
import { staffSnapshotSchema } from './src/lib/store-remote';
import { loadSnapshot } from './src/lib/db/repo';

async function test() {
  const snapshot = await loadSnapshot(false);
  const parsed = staffSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    console.error(JSON.stringify(parsed.error.issues, null, 2));
  } else {
    console.log('SUCCESS');
  }
}
test();
