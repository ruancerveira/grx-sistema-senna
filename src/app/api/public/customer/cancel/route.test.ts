import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { cancelCustomerAppointment } from '@/lib/db/repo';
import { rateLimitCustomerCancel } from '@/lib/api/http';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db/repo');
vi.mock('@/lib/api/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/http')>();
  return { 
    ...actual, 
    rateLimitCustomerCancel: vi.fn(),
    clientIp: vi.fn().mockReturnValue('127.0.0.1')
  };
});
vi.mock('next/headers');

describe('POST /api/public/customer/cancel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cookies).mockReturnValue(Promise.resolve({
      get: vi.fn().mockReturnValue({ value: '11999999999' }),
    }) as any);
    vi.mocked(rateLimitCustomerCancel).mockReturnValue(true);
    vi.mocked(cancelCustomerAppointment).mockResolvedValue({ ok: true });
  });

  it('deve retornar 401 se o cookie grx_client_portal_phone estiver ausente', async () => {
    vi.mocked(cookies).mockReturnValue(Promise.resolve({
      get: vi.fn().mockReturnValue(undefined),
    }) as any);

    const req = new NextRequest('http://localhost/api/public/customer/cancel', {
      method: 'POST',
      body: JSON.stringify({ appointmentId: 'app-1', phone: '11999999999' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(cancelCustomerAppointment).not.toHaveBeenCalled();
  });

  it('deve retornar 403 se o telefone do body divergir do cookie', async () => {
    const req = new NextRequest('http://localhost/api/public/customer/cancel', {
      method: 'POST',
      body: JSON.stringify({ appointmentId: 'app-1', phone: '11888888888' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(cancelCustomerAppointment).not.toHaveBeenCalled();
  });

  it('deve retornar 200 quando o cookie bate com o body e o cancelamento é bem-sucedido', async () => {
    const req = new NextRequest('http://localhost/api/public/customer/cancel', {
      method: 'POST',
      body: JSON.stringify({ appointmentId: 'app-1', phone: '11999999999' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(cancelCustomerAppointment).toHaveBeenCalledWith('app-1', '11999999999');
  });
});
