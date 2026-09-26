import { config } from 'dotenv';
config({ path: '.env.local' });
import { POST } from './src/app/api/staff/mutate/route';
import { NextRequest } from 'next/server';

async function test() {
  const req = new NextRequest("http://localhost:3000/api/staff/mutate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      op: "createAgendaClosure",
      input: {
        date: "2026-09-24",
        startTime: "12:00",
        endTime: "13:00",
        reason: "Test local"
      }
    })
  });
  
  // mock requireStaffSession
  const originalRequireStaffSession = require('./src/lib/auth/session').requireStaffSession;
  require('./src/lib/auth/session').requireStaffSession = async () => ({
    user: { id: "test", email: "test@test.com", user_metadata: { name: "Test" } },
    role: "admin"
  });

  const res = await POST(req);
  const json = await res.json();
  console.log("Status:", res.status);
  console.log("JSON:", json);
}
test();
