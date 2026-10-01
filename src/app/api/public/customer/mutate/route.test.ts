import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { patchClient, findClientByPhone } from '@/lib/db/repositories/clients';
import { rateLimitCustomerMutate } from '@/lib/api/http';
import { cookies } from 'next/headers';

vi.mock('@/lib/db/repositories/clients');
vi.mock('@/lib/api/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/http')>();
  return { 
    ...actual, 
    rateLimitCustomerMutate: vi.fn(),
    clientIp: vi.fn().mockReturnValue('127.0.0.1')
  };
});
vi.mock('next/headers');

describe('POST /api/public/customer/mutate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cookies).mockReturnValue(Promise.resolve({
      get: vi.fn().mockReturnValue({ value: '5511999999999' }),
    }) as any);
    vi.mocked(rateLimitCustomerMutate).mockReturnValue(true);
    vi.mocked(findClientByPhone).mockResolvedValue({ id: 'client-123' } as any);
  });

  it('deve retornar 200 e atualizar birthDate quando payload e cookie são válidos', async () => {
    const req = new Request('http://localhost/api/public/customer/mutate', {
      method: 'POST',
      body: JSON.stringify({ birthDate: '1995-12-01' })
    });
    
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(patchClient).toHaveBeenCalledWith('portal-b2c', 'client-123', { birthDate: '1995-12-01' });
  });

  it('deve retornar 200 e aceitar birthDate como null (remover aniversário)', async () => {
    const req = new Request('http://localhost/api/public/customer/mutate', {
      method: 'POST',
      body: JSON.stringify({ birthDate: null })
    });
    
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(patchClient).toHaveBeenCalledWith('portal-b2c', 'client-123', { birthDate: null });
  });

  it('deve retornar 401 quando o cookie grx_client_portal_phone estiver ausente', async () => {
    vi.mocked(cookies).mockReturnValue(Promise.resolve({ get: vi.fn().mockReturnValue(undefined) }) as any);
    
    const req = new Request('http://localhost/api/public/customer/mutate', { method: 'POST', body: '{}' });
    const res = await POST(req);
    
    expect(res.status).toBe(401);
    expect(patchClient).not.toHaveBeenCalled();
  });

  it('deve retornar 400 quando houver payload inválido (campo extra ou tipo errado)', async () => {
    const req = new Request('http://localhost/api/public/customer/mutate', {
      method: 'POST',
      body: JSON.stringify({ birthDate: 'nao-e-data', admin: true })
    });
    
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(patchClient).not.toHaveBeenCalled();
  });

  it('deve retornar 429 quando exceder o Rate Limit de mutações', async () => {
    vi.mocked(rateLimitCustomerMutate).mockReturnValue(false);
    
    const req = new Request('http://localhost/api/public/customer/mutate', { method: 'POST', body: '{"birthDate":null}' });
    const res = await POST(req);
    
    expect(res.status).toBe(429);
    expect(patchClient).not.toHaveBeenCalled();
  });
});
