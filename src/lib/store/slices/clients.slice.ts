import type { StateCreator } from 'zustand';
import type { BarberState } from '../index';
import type { Client, StoreResult } from '@/lib/types';
import type { ClientInput } from '@/lib/validation';
import { remoteMutate } from '@/lib/store-remote';
import { nowISO, uid } from '@/lib/utils';
import { actorOf, auditEntry, denyAnonymous, pushAudit, STAFF_DENIED } from '../utils';

export interface ClientsSlice {
  clients: Client[];
  createClient: (input: ClientInput) => Promise<StoreResult>;
  updateClient: (id: string, input: ClientInput) => Promise<StoreResult>;
  deleteClient: (id: string) => Promise<StoreResult>;
  archiveClient: (id: string) => Promise<StoreResult>;
}

export const createClientsSlice: StateCreator<
  BarberState,
  [],
  [],
  ClientsSlice
> = (set, get) => ({
  clients: [],

  createClient: async (input) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    const prevClients = get().clients;
    const prevAudit = get().audit;
    const client: Client = { id: uid(), createdAt: nowISO(), active: true, ...input };
    
    set((state) => ({
      clients: [client, ...state.clients],
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "criar",
          "cliente",
          client.id,
          `Cliente "${client.name}" cadastrado.`
        )
      ),
    }));
    
    return get().runRemote(
      () => remoteMutate.createClient(input, client.id),
      () => set({ clients: prevClients, audit: prevAudit })
    );
  },

  updateClient: async (id, input) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    const prevClients = get().clients;
    const prevAudit = get().audit;
    
    set((state) => ({
      clients: state.clients.map((c) => (c.id === id ? { ...c, ...input } : c)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "editar",
          "cliente",
          id,
          `Cliente "${input.name}" atualizado.`
        )
      ),
    }));
    
    return get().runRemote(
      () => remoteMutate.updateClient(id, input),
      () => set({ clients: prevClients, audit: prevAudit })
    );
  },

  deleteClient: async (id) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    const prevClients = get().clients;
    const prevAppointments = get().appointments;
    const prevAudit = get().audit;
    const client = prevClients.find((c) => c.id === id);
    
    set((state) => ({
      clients: state.clients.filter((c) => c.id !== id),
      appointments: state.appointments.filter((a) => a.clientId !== id),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "excluir",
          "cliente",
          id,
          `Cliente "${client?.name ?? id}" removido (agendamentos vinculados também).`
        )
      ),
    }));
    
    return get().runRemote(
      () => remoteMutate.deleteClient(id),
      () => set({ clients: prevClients, appointments: prevAppointments, audit: prevAudit })
    );
  },

  archiveClient: async (id) => {
    if (denyAnonymous(get().session)) return STAFF_DENIED;
    const prevClients = get().clients;
    const prevAudit = get().audit;
    const client = prevClients.find((c) => c.id === id);
    
    set((state) => ({
      clients: state.clients.map((c) => (c.id === id ? { ...c, active: false } : c)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "arquivar",
          "cliente",
          id,
          `Cliente "${client?.name ?? id}" arquivado.`
        )
      ),
    }));
    
    return get().runRemote(
      () => remoteMutate.archiveClient(id),
      () => set({ clients: prevClients, audit: prevAudit })
    );
  },
});
