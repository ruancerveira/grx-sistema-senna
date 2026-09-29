const fs = require('fs');

let code = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

code = code.replace(/id: uid\(\),/g, 'id: uid(),\n    createdAt: nowISO(),');
// Wait, id: uid() is also inside createAppointment!!
// Let's replace ONLY inside buildPublicClient!
// Instead of regex all over, let's just do:
code = code.replace(/function buildPublicClient\([\s\S]*?id: uid\(\),/m, (match) => {
  return match + '\n    createdAt: nowISO(),';
});

// Since I already added createdAt inside createAppointment, let's make sure we don't have it twice. Wait, createAppointment STILL has createdAt! So we only need to patch buildPublicClient.

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', code);
console.log('Fixed buildPublicClient createdAt');
