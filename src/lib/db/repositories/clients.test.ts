import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapClient, insertClient, patchClient, removeClient, archiveClient, getBirthdaysToday, findClientByPhone, canBarberAccessClient } from './clients';
import { admin } from './core';
import type { RawClient } from './core';

vi.mock('./core', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual as object,
    admin: vi.fn(),
    writeAudit: vi.fn().mockResolvedValue(undefined),
    fail: vi.fn((err, msg) => { throw new Error(msg); }),
  };
});

const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockSingle = vi.fn();
const mockOrder = vi.fn();

const mockFrom = vi.fn().mockReturnValue({
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
  select: mockSelect,
});

const mockLimit = vi.fn().mockResolvedValue({ data: [] });
const mockSelectEq = vi.fn().mockReturnValue({ limit: mockLimit });

mockInsert.mockReturnValue({ select: mockSelect });
mockSelect.mockReturnValue({ data: [], single: mockSingle, order: mockOrder, eq: mockSelectEq });
mockOrder.mockReturnValue({ order: mockOrder, data: [] });
mockSingle.mockReturnValue({ data: { id: 'generated-id' }, error: null });

mockUpdate.mockReturnValue({ eq: mockEq });
mockDelete.mockReturnValue({ eq: mockEq });
mockEq.mockReturnValue({ error: null });

describe('Clients Repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (admin as any).mockReturnValue({ from: mockFrom });
  });

  it('maps RawClient correctly including birth_date', () => {
    const raw: RawClient = {
      id: '123', name: 'Z', phone: '99', address: null, email: null,
      plan_id: null, default_price: 10, notes: null, custom_cuts: null, custom_beards: null,
      custom_eyebrows: null, plan_start_date: null, plan_end_date: null, plan_canceled_at: null,
      payment_method: null, fee_amount: null, net_price: null, preferred_barber_id: null, active: true, birth_date: '1990-05-10', created_at: '2026'
    };
    const mapped = mapClient(raw);
    expect(mapped.id).toBe('123');
    expect(mapped.address).toBe('');
    expect(mapped.defaultPrice).toBe(10);
    expect(mapped.birthDate).toBe('1990-05-10');
  });

  it('insertClient formats payload to snake_case and supports birthDate', async () => {
    const input = {
      name: 'Novo', phone: '1', address: 'Rua',
      email: null, defaultPrice: 40, planId: null, notes: null, birthDate: '1995-12-01'
    };
    await insertClient('Actor', input);
    
    expect(mockFrom).toHaveBeenCalledWith('clients');
    const insertPayload = mockInsert.mock.calls[0][0];
    expect(insertPayload.name).toBe('Novo');
    expect(insertPayload.custom_cuts).toBe(0); 
    expect(insertPayload.birth_date).toBe('1995-12-01');
  });

  it('insertClient reativa e atualiza cliente se o telefone já existir no banco em vez de criar duplicata', async () => {
    mockSelect.mockReturnValueOnce({ data: [{ id: 'existing-client-id', phone: '11999999999', active: false }] });
    const input = {
      name: 'Cliente Reativado',
      phone: '(11) 99999-9999',
      address: 'Rua Reativada',
      email: 'reativado@exemplo.com',
      defaultPrice: 50,
      planId: 'plan-1',
      notes: 'Voltando',
      birthDate: '1990-01-01',
    };
    await insertClient('Actor', input);

    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Cliente Reativado',
      phone: '(11) 99999-9999',
      active: true,
      plan_id: 'plan-1',
    }));
    expect(mockEq).toHaveBeenCalledWith('id', 'existing-client-id');
  });

  it('patchClient updates correctly targeting id with birthDate', async () => {
    const input = {
      name: 'Editado', phone: '2', address: 'B',
      email: null, defaultPrice: 50, planId: null, notes: null, birthDate: '1998-02-15'
    };
    await patchClient('Actor', 'client-id', input);

    expect(mockFrom).toHaveBeenCalledWith('clients');
    expect(mockUpdate).toHaveBeenCalled();
    const updatePayload = mockUpdate.mock.calls[0][0];
    expect(updatePayload.name).toBe('Editado');
    expect(updatePayload.custom_beards).toBe(0);
    expect(updatePayload.birth_date).toBe('1998-02-15');
    expect(mockEq).toHaveBeenCalledWith('id', 'client-id');
  });

  it('removeClient deletes correctly targeting id', async () => {
    await removeClient('Actor', 'client-id');
    expect(mockFrom).toHaveBeenCalledWith('clients');
    expect(mockDelete).toHaveBeenCalled();
    expect(mockEq).toHaveBeenCalledWith('id', 'client-id');
  });

  it('archiveClient sets active to false via update', async () => {
    const chain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ error: null }),
    };
    (admin as any).mockReturnValue({ from: () => chain });
    
    await archiveClient('Actor', 'client-id');
    
    expect(chain.update).toHaveBeenCalledWith(expect.objectContaining({ active: false, plan_id: null }));
    expect(chain.eq).toHaveBeenCalledWith('id', 'client-id');
  });

  it('getBirthdaysToday calls RPC function and maps results correctly', async () => {
    const mockRpc = vi.fn().mockResolvedValue({
      data: [{
        id: 'c-aniversariante', name: 'Ani', phone: '123', address: null, email: null,
        plan_id: null, default_price: 10, notes: null, custom_cuts: null, custom_beards: null,
        custom_eyebrows: null, plan_start_date: null, plan_end_date: null, plan_canceled_at: null,
        payment_method: null, fee_amount: null, net_price: null, preferred_barber_id: null, 
        active: true, birth_date: '1990-05-10', created_at: '2026'
      }],
      error: null
    });
    (admin as any).mockReturnValue({ rpc: mockRpc });

    const results = await getBirthdaysToday(5, 10);

    expect(mockRpc).toHaveBeenCalledWith('get_active_birthdays', { p_month: 5, p_day: 10 });
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('c-aniversariante');
    expect(results[0].name).toBe('Ani');
    expect(results[0].birthDate).toBe('1990-05-10');
  });

  it('getBirthdaysToday throws when RPC returns error', async () => {
    const mockRpc = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('RPC failed')
    });
    (admin as any).mockReturnValue({ rpc: mockRpc });

    await expect(getBirthdaysToday(5, 10)).rejects.toThrow('Erro ao buscar aniversariantes');
  });

  it('getBirthdaysToday returns empty array when no birthdays today', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: [], error: null });
    (admin as any).mockReturnValue({ rpc: mockRpc });

    const results = await getBirthdaysToday(3, 15);
    expect(results).toHaveLength(0);
  });

  it('findClientByPhone returns client when found', async () => {
    const mockMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'c-1', name: 'Ani', phone: '55119999', address: null, email: null,
        plan_id: null, default_price: 10, notes: null, custom_cuts: null, custom_beards: null,
        custom_eyebrows: null, plan_start_date: null, plan_end_date: null, plan_canceled_at: null,
        payment_method: null, fee_amount: null, net_price: null, preferred_barber_id: null, 
        active: true, birth_date: null, created_at: '2026'
      },
      error: null
    });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
    };
    (admin as any).mockReturnValue({ from: () => chain });

    const result = await findClientByPhone('55119999');
    expect(chain.select).toHaveBeenCalledWith('*');
    expect(chain.eq).toHaveBeenCalledWith('phone', '55119999');
    expect(result?.id).toBe('c-1');
  });

  it('findClientByPhone returns null when not found', async () => {
    const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
    };
    (admin as any).mockReturnValue({ from: () => chain });

    const result = await findClientByPhone('55110000');
    expect(result).toBeNull();
  });

  describe('canBarberAccessClient - Isolamento e Fallback Legado', () => {
    it('retorna true quando preferredBarberId coincide com o barbeiro', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'c-will', name: 'Will Cli', preferred_barber_id: 'barber-2' },
        error: null,
      });
      (admin as any).mockReturnValue({
        from: (table: string) => ({
          select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }),
        }),
      });

      const allowed = await canBarberAccessClient('c-will', 'barber-2');
      expect(allowed).toBe(true);
    });

    it('retorna false quando preferredBarberId pertence a outro barbeiro', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'c-caio', name: 'Caio Cli', preferred_barber_id: 'senna' },
        error: null,
      });
      (admin as any).mockReturnValue({
        from: (table: string) => ({
          select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }),
        }),
      });

      const allowed = await canBarberAccessClient('c-caio', 'barber-2');
      expect(allowed).toBe(false);
    });

    it('concede acesso baseado no histórico de agendamentos quando preferredBarberId for nulo', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'c-sem-pref', name: 'Cliente Sem Pref', preferred_barber_id: null },
        error: null,
      });
      (admin as any).mockReturnValue({
        from: (table: string) => {
          if (table === 'clients') {
            return { select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }) };
          }
          if (table === 'appointments') {
            return {
              select: () => ({
                eq: () => Promise.resolve({ data: [{ barber_id: 'barber-2' }], error: null }),
              }),
            };
          }
          return {};
        },
      });

      const allowedWill = await canBarberAccessClient('c-sem-pref', 'barber-2');
      expect(allowedWill).toBe(true);
    });

    it('rejeita barbeiro diferente do histórico de agendamentos quando preferredBarberId for nulo', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'c-caio-appt', name: 'Cliente do Caio', preferred_barber_id: null },
        error: null,
      });
      (admin as any).mockReturnValue({
        from: (table: string) => {
          if (table === 'clients') {
            return { select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }) };
          }
          if (table === 'appointments') {
            return {
              select: () => ({
                eq: () => Promise.resolve({ data: [{ barber_id: 'senna' }], error: null }),
              }),
            };
          }
          return {};
        },
      });

      const allowedWill = await canBarberAccessClient('c-caio-appt', 'barber-2');
      expect(allowedWill).toBe(false);
    });

    it('aplica fallback legado (DEFAULT_LEGACY_BARBER_ID = senna) para cliente histórico sem agendamentos', async () => {
      const mockSingle = vi.fn().mockResolvedValue({
        data: { id: 'c-legado', name: 'Cliente Legado', preferred_barber_id: null },
        error: null,
      });
      (admin as any).mockReturnValue({
        from: (table: string) => {
          if (table === 'clients') {
            return { select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }) };
          }
          if (table === 'appointments') {
            return {
              select: () => ({
                eq: () => Promise.resolve({ data: [], error: null }),
              }),
            };
          }
          return {};
        },
      });

      const allowedCaio = await canBarberAccessClient('c-legado', 'senna');
      const allowedWill = await canBarberAccessClient('c-legado', 'barber-2');

      expect(allowedCaio).toBe(true);
      expect(allowedWill).toBe(false);
    });
  });
});
