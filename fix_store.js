
const fs = require("fs");
let lines = fs.readFileSync("src/lib/store.ts", "utf8").split("\n");

const correctBlock = `      setAppointmentStatus: async (id, status, paymentMethod) => {
        if (denyAnonymous(get().session)) return STAFF_DENIED;
        if (get().syncMode === "local") {
          pullAgendaFromStorage(get, set);
        }
        const prevAppointments = get().appointments;
        const prevOccupancy = get().occupancy;
        const prevAudit = get().audit;
        
        let paymentDesc = "";
        if (paymentMethod) paymentDesc = " (" + paymentMethod + ")";
        
        set((state) => {
          const nextAppointments = state.appointments.map((a) => (a.id === id ? { ...a, status, paymentMethod } : a));
          return {
            appointments: nextAppointments,
            occupancy: nextAppointments.map(toSlotOccupancy),
            audit: pushAudit(
              state.audit,
              auditEntry(
                actorOf(state.session),
                "editar",
                "agendamento",
                id,
                \`Status do agendamento alterado para "\${status}"\${paymentDesc}.\`
              )
            )
          };
        });
        notifyAgendaUpdated();
        if (get().syncMode === "remote") {
          return runRemote(
            () => remoteMutate.setAppointmentStatus(id, status, paymentMethod),
            () => set({ appointments: prevAppointments, occupancy: prevOccupancy, audit: prevAudit })
          );
        }
        return { ok: true };
      },`;

lines.splice(1147, 20, correctBlock);
fs.writeFileSync("src/lib/store.ts", lines.join("\n"));

