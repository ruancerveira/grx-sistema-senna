import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type Service, type StoreResult, type ID } from "@/lib/types";
import { type ServiceInput } from "@/lib/validation";
import { uid } from "@/lib/utils";
import { auditEntry, actorOf, pushAudit } from "../utils";
import { remoteMutate } from "@/lib/store-remote";

export interface ServicesSlice {
  services: Service[];
  createService: (input: ServiceInput) => Promise<StoreResult>;
  updateService: (id: ID, input: ServiceInput) => Promise<StoreResult>;
  deleteService: (id: ID) => Promise<StoreResult>;
}

export const createServicesSlice: StateCreator<
  BarberState,
  [],
  [],
  ServicesSlice
> = (set, get) => ({
  services: [],

  createService: async (input) => {
    const prevServices = get().services;
    const prevAudit = get().audit;
    const barberId = input.barberId || get().session?.barberId || "senna";
    const serviceInput = { ...input, barberId };
    const service: Service = { id: `srv-${uid()}`, ...serviceInput };
    
    set((state) => ({
      services: [service, ...state.services],
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "criar",
          "servico",
          service.id,
          `Serviço "${service.name}" criado.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.createService(serviceInput),
      () => set({ services: prevServices, audit: prevAudit })
    );
  },

  updateService: async (id, input) => {
    const prevServices = get().services;
    const prevAudit = get().audit;
    
    set((state) => ({
      services: state.services.map((item) => (item.id === id ? { ...item, ...input } : item)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "editar",
          "servico",
          id,
          `Serviço "${input.name}" atualizado.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.updateService(id, input),
      () => set({ services: prevServices, audit: prevAudit })
    );
  },

  deleteService: async (id) => {
    const linked = get().appointments.some((item) => item.serviceId === id);
    if (linked) {
      return {
        ok: false,
        error: "Este serviço tem horários marcados. Cancele-os antes de excluir.",
      };
    }

    const prevServices = get().services;
    const prevAudit = get().audit;
    const service = prevServices.find((item) => item.id === id);

    set((state) => ({
      services: state.services.filter((item) => item.id !== id),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "excluir",
          "servico",
          id,
          `Serviço "${service?.name ?? id}" removido.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.deleteService(id),
      () => set({ services: prevServices, audit: prevAudit })
    );
  },
});
