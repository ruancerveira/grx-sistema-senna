import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { findBarber, admin } from '@/lib/db/repo';
import { rateLimitCustomerPortal } from '@/lib/api/http';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db/repo', () => ({
  findBarber: vi.fn(),
  admin: vi.fn(),
}));

vi.mock('@/lib/api/http', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { 
    ...actual, 
    rateLimitCustomerPortal: vi.fn(),
    clientIp: vi.fn().mockReturnValue('127.0.0.1')
  };
});

describe('POST /api/public/customer/preferred-barber', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimitCustomerPortal).mockReturnValue(true);
  });

  it('deve retornar 400 se o barbeiro não existir ou estiver inativo', async () => {
    vi.mocked(findBarber).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/public/customer/preferred-barber', {
      method: 'POST',
      body: JSON.stringify({ phone: '11999999999', barberId: 'barber-inexistente' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain('Profissional não disponível');
  });

  it('deve retornar 200 e atualizar quando o barbeiro é válido e ativo', async () => {
    vi.mocked(findBarber).mockResolvedValue({ id: 'senna', name: 'Caio', slug: 'senna', active: true, email: null, phone: null, avatarUrl: null });

    vi.mocked(admin).mockReturnValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'clients') {
          return {
            select: vi.fn().mockReturnValue({
              data: [{ id: 'cli-1', phone: '11999999999', preferred_barber_id: null }],
              error: null,
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        return {};
      }),
    } as any);

    const req = new NextRequest('http://localhost/api/public/customer/preferred-barber', {
      method: 'POST',
      body: JSON.stringify({ phone: '11999999999', barberId: 'senna' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.preferredBarberId).toBe('senna');
  });
});
