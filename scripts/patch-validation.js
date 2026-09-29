const fs = require('fs');
let code = fs.readFileSync('src/lib/validation.ts', 'utf8');

const schemas = ['clientSchema', 'agendaClosureSchema', 'serviceSchema', 'appointmentSchema', 'expenseSchema', 'publicBookingSchema', 'planRowSchema'];

schemas.forEach(name => {
  const regex = new RegExp('export const ' + name + ' = z\\.object\\(\\{', 'g');
  if (name === 'publicBookingSchema') {
    code = code.replace(regex, 'export const ' + name + ' = z.object({\n  barberId: z.string().min(1, "Selecione o barbeiro"),');
  } else {
    code = code.replace(regex, 'export const ' + name + ' = z.object({\n  barberId: z.string().optional(),');
  }
});

fs.writeFileSync('src/lib/validation.ts', code);
console.log('validation.ts updated');
