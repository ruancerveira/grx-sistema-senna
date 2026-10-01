const fs = require('fs');

let repo = fs.readFileSync('src/lib/db/repo.ts', 'utf8');
if (!repo.includes('barbers: import("@/lib/types").Barber[];')) {
  repo = repo.replace('clients: ReturnType<typeof mapClient>[];', 'barbers: import("@/lib/types").Barber[];\n  clients: ReturnType<typeof mapClient>[];');
}
if (!repo.includes('db.from("barbers").select("*")')) {
  repo = repo.replace('const [clients, appointments', 'const [barbers, clients, appointments');
  repo = repo.replace('db.from("clients").select("*"),', 'db.from("barbers").select("*").order("name"),\n        db.from("clients").select("*"),');
  repo = repo.replace('clients: clients.data?.map(mapClient) ?? [],', 'barbers: barbers.data?.map(b => ({\n          id: b.id,\n          name: b.name,\n          slug: b.slug,\n          email: b.email,\n          phone: b.phone,\n          avatarUrl: b.avatar_url,\n          active: b.active\n        })) ?? [],\n        clients: clients.data?.map(mapClient) ?? [],');
}
fs.writeFileSync('src/lib/db/repo.ts', repo);

let snap = fs.readFileSync('src/lib/store/slices/snapshot.slice.ts', 'utf8');
if (!snap.includes('barbers: import("@/lib/types").Barber[];')) {
  snap = snap.replace('session: SessionUser | null;', 'barbers: import("@/lib/types").Barber[];\n  session: SessionUser | null;');
  snap = snap.replace('return {', 'return {\n    barbers: [],');
  snap = snap.replace('session: snapshot.session,', 'barbers: snapshot.barbers || [],\n          session: snapshot.session,');
}
fs.writeFileSync('src/lib/store/slices/snapshot.slice.ts', snap);
