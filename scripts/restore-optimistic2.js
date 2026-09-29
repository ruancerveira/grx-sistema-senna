const fs = require('fs');

let backup = fs.readFileSync('src/lib/store_backup.ts', 'utf8');
let a = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// Find update, setStatus, delete
let fns = ['updateAppointment: async', 'setAppointmentStatus: async', 'deleteAppointment: async'];

let res = '';

fns.forEach(fn => {
  let start = backup.indexOf(fn);
  let depth = 0;
  let end = -1;
  for (let i = start; i < backup.length; i++) {
    if (backup[i] === '{') depth++;
    if (backup[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i + 1; // Include the '}'
        if (backup[i+1] === ',') end++; // Include the ','
        break;
      }
    }
  }
  let code = backup.substring(start, end) + '\n';
  
  // Clean syncMode
  code = code.replace(/if \(get\(\)\.syncMode === "local"\) \{\s*pullAgendaFromStorage\(get, set\);\s*\}/g, '');
  code = code.replace(/if \(get\(\)\.syncMode === "remote"\) \{\s*return runRemote\(([\s\S]*?)\);\s*\}/g, 'return get().runRemote($1);');
  code = code.replace(/return \{ ok: true \};\s*\}/g, '}');
  
  res += code + '\n';
});

let currentUpdateStart = a.indexOf('updateAppointment: async (id, input) => {');
if (currentUpdateStart !== -1) {
  let goodCode = a.substring(0, currentUpdateStart);
  a = goodCode + res + '  };\n};\n';
  fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', a);
}
