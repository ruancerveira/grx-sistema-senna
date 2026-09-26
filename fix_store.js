
const fs = require('fs');
let code = fs.readFileSync('src/lib/store.ts', 'utf8');
let endStore = code.indexOf('name: STORE_PERSIST_KEY');
if (endStore > 0) {
    let lastBrace = code.lastIndexOf('}', endStore);
    let closing = code.substring(0, lastBrace + 1) + '\n);\n';
    closing += 'export function applyRemoteAgendaFromStorage(): void {}\n';
    closing += 'export function useStoreHydrated(): boolean { return true; }\n';
    closing += 'export function useStoreReady(): boolean { return useBarberStore((state) => state.syncReady); }\n';
    fs.writeFileSync('src/lib/store.ts', closing);
    console.log('Fixed!');
}

