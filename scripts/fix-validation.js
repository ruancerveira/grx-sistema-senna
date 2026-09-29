const fs = require('fs');
let c = fs.readFileSync('src/lib/validation.ts', 'utf8');

c = c.replace('barberId: z.string().default(" senna\\), serviceId: z.string(),', 'barberId: z.string().default("senna"), serviceId: z.string(),');
c = c.replace('barberId: z.string().default("senna"), serviceId: z.string(),', 'barberId: z.string().default("senna"),\n    serviceId: z.string(),');

// Also need to add barberId to publicBookingSchema specifically
if (!c.includes('barberId: z.string().default("senna"),\n    name: z.string()')) {
  c = c.replace('export const publicBookingSchema = z.object({', 'export const publicBookingSchema = z.object({\n    barberId: z.string().default("senna"),');
}

fs.writeFileSync('src/lib/validation.ts', c);
