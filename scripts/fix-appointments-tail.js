const fs = require('fs');

let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

let updateStart = c.indexOf('updateAppointment: async (id, input) => {');
if (updateStart !== -1) {
  let goodCode = c.substring(0, updateStart);
  let tail = `updateAppointment: async (id, input) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.updateAppointment(id, input));
  },
  setAppointmentStatus: async (id, status, paymentMethod) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.updateAppointmentStatus(id, status, paymentMethod));
  },
  deleteAppointment: async (id) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    return get().runRemote(() => remoteMutate.deleteAppointment(id));
  }
};
`;
  c = goodCode + tail;
  fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);
}
