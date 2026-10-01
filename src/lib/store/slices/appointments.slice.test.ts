import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useBarberStore } from '../index';
import * as remoteMutate from '@/lib/store-remote';

vi.mock('@/lib/store-remote', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...(actual as any),
    remoteMutate: {
      createAppointment: vi.fn(),
      updateAppointment: vi.fn(),
      deleteAppointment: vi.fn(),
      setAppointmentStatus: vi.fn(),
    },
    postCustomerBooking: vi.fn(),
    postCustomerCancel: vi.fn(),
    postCustomerReschedule: vi.fn(),
    postCustomerCancelPlan: vi.fn(),
    fetchCustomerPortal: vi.fn(),
  };
});

describe('Store - Appointments Slice', () => {
  const mockSession = { id: 'user1', role: 'admin', name: 'Ruan', email: 'ruan@teste.com' };

  beforeEach(() => {
    useBarberStore.setState({
      session: mockSession as any,
      appointments: [],
      occupancy: [],
      audit: [],
      services: [{ id: 'svc1', name: 'Corte', durationMin: 30, active: true, price: 50 } as any],
      clients: [{ id: 'client1', name: 'Test', phone: '11999999999' } as any]
    });
    vi.clearAllMocks();
  });

  it('createAppointment calls remote and updates state', async () => {
    vi.mocked(remoteMutate.remoteMutate.createAppointment).mockResolvedValue({ ok: true });
    
    const input = { clientId: 'client1', serviceId: 'svc1', date: '2026-01-01', time: '10:00', notes: null, price: 50, status: 'agendado' };
    const res = await useBarberStore.getState().createAppointment(input as any);
    
    expect(res.ok).toBe(true);
    expect(remoteMutate.remoteMutate.createAppointment).toHaveBeenCalled();
    const state = useBarberStore.getState();
    expect(state.appointments).toHaveLength(1);
    expect(state.audit[0].action).toBe('criar');
  });

  it('updateAppointment calls remote and updates state', async () => {
    useBarberStore.setState({
      appointments: [{ id: 'apt1', clientId: 'client1', serviceId: 'svc1', date: '2026-01-01', time: '10:00', price: 50, listPrice: 50, priceKind: 'tabela', status: 'agendado', notes: null, createdAt: '2026-01-01' }]
    });
    vi.mocked(remoteMutate.remoteMutate.updateAppointment).mockResolvedValue({ ok: true });
    
    const input = { clientId: 'client1', serviceId: 'svc1', date: '2026-01-01', time: '11:00', notes: null, price: 50, status: 'agendado' as const };
    const res = await useBarberStore.getState().updateAppointment('apt1', input as any);
    
    expect(res.ok).toBe(true);
    const state = useBarberStore.getState();
    expect(state.appointments[0].time).toBe('11:00');
    expect(state.audit[0].action).toBe('editar');
  });

  it('deleteAppointment calls remote and updates state', async () => {
    useBarberStore.setState({
      appointments: [{ id: 'apt1', clientId: 'client1', serviceId: 'svc1', date: '2026-01-01', time: '10:00', price: 50, listPrice: 50, priceKind: 'tabela', status: 'agendado', notes: null, createdAt: '2026-01-01' }]
    });
    vi.mocked(remoteMutate.remoteMutate.deleteAppointment).mockResolvedValue({ ok: true });
    
    const res = await useBarberStore.getState().deleteAppointment('apt1');
    
    expect(res.ok).toBe(true);
    const state = useBarberStore.getState();
    expect(state.appointments).toHaveLength(0);
    expect(state.audit[0].action).toBe('excluir');
  });
});
