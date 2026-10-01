import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useBarberStore } from '../index';
import * as remoteMutate from '@/lib/store-remote';

vi.mock('@/lib/store-remote', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...(actual as any),
    remoteMutate: {
      createClient: vi.fn(),
      updateClient: vi.fn(),
      deleteClient: vi.fn(),
      archiveClient: vi.fn(),
    },
  };
});

describe('Store - Clients Slice', () => {
  const mockSession = { id: 'user1', role: 'admin', name: 'Ruan', email: 'ruan@teste.com' };

  beforeEach(() => {
    useBarberStore.setState({
      session: mockSession as any,
      clients: [{ id: 'client1', name: 'Original', phone: '123', address: '', email: null, planId: null, defaultPrice: 0, notes: null, createdAt: '2026-01-01', active: true }],
      appointments: [{ id: 'apt1', clientId: 'client1', serviceId: 'svc1', date: '2026-01-01', time: '10:00', price: 50, listPrice: 50, priceKind: 'tabela', status: 'agendado', notes: null, createdAt: '2026-01-01' }],
      audit: [],
    });
    vi.clearAllMocks();
  });

  it('createClient calls remote and updates state', async () => {
    vi.mocked(remoteMutate.remoteMutate.createClient).mockResolvedValue({ ok: true });
    
    const input = { name: 'New Client', phone: '999', address: '', email: null, planId: null, defaultPrice: 0, notes: null };
    const res = await useBarberStore.getState().createClient(input);
    
    expect(res.ok).toBe(true);
    expect(remoteMutate.remoteMutate.createClient).toHaveBeenCalled();
    const state = useBarberStore.getState();
    expect(state.clients).toHaveLength(2);
    expect(state.clients[0].name).toBe('New Client');
    expect(state.audit[0].action).toBe('criar');
  });

  it('updateClient calls remote and updates state', async () => {
    vi.mocked(remoteMutate.remoteMutate.updateClient).mockResolvedValue({ ok: true });
    
    const input = { name: 'Updated', phone: '123', address: '', email: null, planId: null, defaultPrice: 0, notes: null };
    const res = await useBarberStore.getState().updateClient('client1', input);
    
    expect(res.ok).toBe(true);
    expect(remoteMutate.remoteMutate.updateClient).toHaveBeenCalledWith('client1', input);
    const state = useBarberStore.getState();
    expect(state.clients.find(c => c.id === 'client1')?.name).toBe('Updated');
    expect(state.audit[0].action).toBe('editar');
  });

  it('deleteClient calls remote and cascades appointments', async () => {
    vi.mocked(remoteMutate.remoteMutate.deleteClient).mockResolvedValue({ ok: true });
    
    const res = await useBarberStore.getState().deleteClient('client1');
    
    expect(res.ok).toBe(true);
    expect(remoteMutate.remoteMutate.deleteClient).toHaveBeenCalledWith('client1');
    const state = useBarberStore.getState();
    expect(state.clients).toHaveLength(0);
    expect(state.appointments).toHaveLength(0); // cascaded
    expect(state.audit[0].action).toBe('excluir');
  });

  it('archiveClient calls remote and updates state', async () => {
    vi.mocked(remoteMutate.remoteMutate.archiveClient).mockResolvedValue({ ok: true });
    
    const res = await useBarberStore.getState().archiveClient('client1');
    
    expect(res.ok).toBe(true);
    expect(remoteMutate.remoteMutate.archiveClient).toHaveBeenCalledWith('client1');
    const state = useBarberStore.getState();
    expect(state.clients.find(c => c.id === 'client1')?.active).toBe(false);
    expect(state.audit[0].action).toBe('arquivar');
  });
});
