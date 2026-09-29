const fs = require('fs');
let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

c = c.replace(
  'fetchCustomerPortalData: (phone: string, name?: string) => Promise<CustomerPortalResponse | null>;',
  'fetchCustomerPortalData: (phone: string, name?: string, email?: string) => Promise<CustomerPortalResponse | null>;'
);

c = c.replace(
  'fetchCustomerPortalData: async (phone: string, name?: string): Promise<CustomerPortalResponse | null> => {',
  'fetchCustomerPortalData: async (phone: string, name?: string, email?: string): Promise<CustomerPortalResponse | null> => {'
);

c = c.replace(
  'return fetchCustomerPortal(phone, name);',
  'return fetchCustomerPortal(phone, name, email);'
);

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);
