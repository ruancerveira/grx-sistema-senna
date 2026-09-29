const fs = require('fs');

let bw = fs.readFileSync('src/components/booking/booking-wizard.tsx', 'utf8');
bw = bw.replace(/  const syncMode = useBarberStore\(\(state\) => state\.syncMode\);\r?\n/, '');
bw = bw.replace(/    if \(syncMode === "remote"\) return occupancyRemote;\r?\n/, '    return occupancyRemote;\n');
bw = bw.replace(/\[appointments, occupancyRemote, syncMode, reschedulingAppointment\]/, '[appointments, occupancyRemote, reschedulingAppointment]');
fs.writeFileSync('src/components/booking/booking-wizard.tsx', bw);

let sync = fs.readFileSync('src/components/store-sync.tsx', 'utf8');
sync = sync.replace(/      if \(syncMode !== "remote"\) return;\r?\n/, '');
sync = sync.replace(/      const \{ syncMode \} = useBarberStore\.getState\(\);\r?\n/, '');
sync = sync.replace(/      if \(syncMode === "local"\) \{[\s\S]*?\}\r?\n/, '');
fs.writeFileSync('src/components/store-sync.tsx', sync);

console.log('Fixed');
