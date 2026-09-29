const fs = require('fs');

let c = fs.readFileSync('src/lib/types.ts', 'utf8');

if (!c.includes('readonly barberId?: string;')) {
  c = c.replace(/export interface SessionUser \{([\s\S]*?)\}/, 'export interface SessionUser {$1  readonly barberId?: string;\n}');
}

if (!c.includes('barberId?: string;') || c.indexOf('barberId?: string;') === c.lastIndexOf('barberId?: string;')) {
  // Add barberId to Appointment if it's not already there (the first check is false if it's only in Barber)
  c = c.replace(/export interface Appointment \{([\s\S]*?)clientId: ID;/, 'export interface Appointment {$1clientId: ID;\n  barberId?: string;');
}

fs.writeFileSync('src/lib/types.ts', c);
