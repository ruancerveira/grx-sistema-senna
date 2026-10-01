const fs = require('fs');
let c = fs.readFileSync('src/lib/auth/staff-cookie.ts', 'utf8');

if (!c.includes('barberId: z.string().optional()')) {
  c = c.replace('role: z.enum(["admin", "gerente", "barbeiro"]),', 'role: z.enum(["admin", "gerente", "barbeiro"]),\n  barberId: z.string().optional(),');
}

c = c.replace(
  'phone?: string | null,\n): string | null {',
  'phone?: string | null,\n  barberId?: string,\n): string | null {'
);

c = c.replace(
  'phone: phone ?? null,\n  };\n  const body',
  'phone: phone ?? null,\n    barberId,\n  };\n  const body'
);

c = c.replace(
  'phone: payload.phone ?? null,\n  };\n}',
  'phone: payload.phone ?? null,\n    barberId: payload.barberId,\n  };\n}'
);

fs.writeFileSync('src/lib/auth/staff-cookie.ts', c);
