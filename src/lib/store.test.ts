import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useBarberStore } from './store/index';
import * as remote from '@/lib/store-remote';

// Mock dependencies
vi.mock('@/lib/store-remote', () => ({
  fetchStaffState: vi.fn(),
  postLogin: vi.fn(),
  postLogout: vi.fn(),
  fetchHealth: vi.fn(),
  fetchPublicAgenda: vi.fn(),
  fetchCustomerPortal: vi.fn(),
  fetchMe: vi.fn(),
}));

describe('Store - Snapshot & Session', () => {
  beforeEach(() => {
    useBarberStore.setState({
      session: null,
      clients: [],
      appointments: [],
    });
    vi.clearAllMocks();
  });

  it('pullStaffState hydrates state', async () => {
    const mockSnapshot = {
      clients: [{ id: '1', name: 'Ruan', phone: '123' }],
      plans: [],
      services: [],
      appointments: [],
      products: [],
      sales: [],
      expenses: [],
      agendaClosures: [],
      audit: [],
    };
    
    vi.mocked(remote.fetchStaffState).mockResolvedValue(mockSnapshot as any);

    await useBarberStore.getState().pullStaffState();
    
    expect(remote.fetchStaffState).toHaveBeenCalledWith(false);
    expect(useBarberStore.getState().clients).toEqual(mockSnapshot.clients);
  });

  it('login updates session', async () => {
    const mockUser = { id: 'user1', role: 'gerente', name: 'Ruan', email: 'ruan@teste.com' };
    vi.mocked(remote.postLogin).mockResolvedValue({ ok: true, data: { user: mockUser } });
    vi.mocked(remote.fetchMe).mockResolvedValue(mockUser as any);
    
    // Stub pullStaffState so it doesn't fail
    const spy = vi.spyOn(useBarberStore.getState(), 'pullStaffState').mockResolvedValue();

    const result = await useBarberStore.getState().login('ruan@teste.com', '123456');
    
    expect(result.ok).toBe(true);
    expect(useBarberStore.getState().session).toEqual(mockUser);
    expect(spy).toHaveBeenCalled();
  });

  it('logout clears session', async () => {
    useBarberStore.setState({ session: { id: 'u1', role: 'admin', name: 'A', email: 'a@a.com' } });
    vi.mocked(remote.postLogout).mockResolvedValue();
    vi.mocked(remote.fetchPublicAgenda).mockResolvedValue({ services: [], occupancy: [] });

    await useBarberStore.getState().logout();

    expect(remote.postLogout).toHaveBeenCalled();
    expect(useBarberStore.getState().session).toBeNull();
  });
});
