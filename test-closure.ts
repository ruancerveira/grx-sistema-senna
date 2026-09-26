import { config } from 'dotenv';
config({ path: '.env.local' });
import { insertAgendaClosure } from './src/lib/db/repo';

async function test() {
  try {
    await insertAgendaClosure("test", {
      date: "2026-09-24",
      startTime: "12:00",
      endTime: "13:00",
      reason: "Almoço"
    });
    console.log("SUCCESS");
  } catch (err) {
    console.error("FAIL", err);
  }
}
test();
