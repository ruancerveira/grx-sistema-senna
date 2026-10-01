const fs = require('fs');

let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');
c = c.replace('appointments: Appointment[];', 'appointments: Appointment[];\n  agendaClosures: import("@/lib/types").AgendaClosure[];');
c = c.replace('appointments: [],', 'appointments: [],\n  agendaClosures: [],');
fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);

let i = fs.readFileSync('src/lib/store/index.ts', 'utf8');
i += `\nexport type SyncMode = "unknown" | "local" | "remote";\n`;
i += `export function applyRemoteAgendaFromStorage(): void {}\n`;
i += `export function useStoreHydrated(): boolean { return true; }\n`;
i += `export function useStoreReady(): boolean { return useBarberStore((state) => state.syncReady); }\n`;
fs.writeFileSync('src/lib/store/index.ts', i);
