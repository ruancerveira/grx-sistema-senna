import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapClient, insertClient, patchClient, removeClient, archiveClient } from './clients';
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

const mockFrom = vi.fn().mockReturnValue({
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
});

mockInsert.mockReturnValue({ select: mockSelect });
mockSelect.mockReturnValue({ single: mockSingle });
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
    
    expect(chain.update).toHaveBeenCalledWith({ active: false });
    expect(chain.eq).toHaveBeenCalledWith('id', 'client-id');
  });
});
