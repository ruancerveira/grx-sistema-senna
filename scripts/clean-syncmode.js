const fs = require('fs');

let ss = fs.readFileSync('src/lib/store/slices/snapshot.slice.ts', 'utf8');
ss = ss.replace(/  syncMode: 'unknown' \| 'local' \| 'remote';\n  syncReady: boolean;\n/, '');
ss = ss.replace(/  syncMode: 'unknown',\n  syncReady: false,\n/, '');
fs.writeFileSync('src/lib/store/slices/snapshot.slice.ts', ss);

let idx = fs.readFileSync('src/lib/store/index.ts', 'utf8');
idx = idx.replace(/export type SyncMode = "unknown" \| "local" \| "remote";\n\n/, '');
fs.writeFileSync('src/lib/store/index.ts', idx);

let bw = fs.readFileSync('src/components/booking/booking-wizard.tsx', 'utf8');
bw = bw.replace(/  const syncMode = useBarberStore\(\(state\) => state\.syncMode\);\n/, '');
bw = bw.replace(/    if \(syncMode === "remote"\) return occupancyRemote;\n/, '    return occupancyRemote;\n');
bw = bw.replace(/  }, \[appointments, occupancyRemote, syncMode, reschedulingAppointment\]\);/, '  }, [appointments, occupancyRemote, reschedulingAppointment]);');
fs.writeFileSync('src/components/booking/booking-wizard.tsx', bw);

let sync = fs.readFileSync('src/components/store-sync.tsx', 'utf8');
sync = sync.replace(/const \{ syncMode, session, pullStaffState, pullPublicCatalog \} = useBarberStore\.getState\(\);/, 'const { session, pullStaffState, pullPublicCatalog } = useBarberStore.getState();');
sync = sync.replace(/      if \(syncMode !== "remote"\) return;\n/, '');
sync = sync.replace(/      const \{ syncMode \} = useBarberStore\.getState\(\);\n      if \(syncMode === "local"\) \{[\s\S]*?\}\n/, '');
fs.writeFileSync('src/components/store-sync.tsx', sync);

let login = fs.readFileSync('src/app/login/page.tsx', 'utf8');
login = login.replace(/  const syncMode = useBarberStore\(\(s\) => s\.syncMode\);\n/, '');
fs.writeFileSync('src/app/login/page.tsx', login);

let backup = fs.readFileSync('src/components/settings/settings-backup-tab.tsx', 'utf8');
backup = backup.replace(/  const syncMode = useBarberStore\(\(s\) => s\.syncMode\);\n/, '');
backup = backup.replace(/\{syncMode === "remote" \? "Postgres Supabase" : "Nuvem Local Persistida"\}/, 'Postgres Supabase');
fs.writeFileSync('src/components/settings/settings-backup-tab.tsx', backup);

console.log('Removed syncMode');
