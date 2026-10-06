import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { rescheduleCustomerAppointment } from '@/lib/db/repo';
import { rateLimitCustomerReschedule } from '@/lib/api/http';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db/repo');
vi.mock('@/lib/api/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/http')>();
  return { 
    ...actual, 
    rateLimitCustomerReschedule: vi.fn(),
    clientIp: vi.fn().mockReturnValue('127.0.0.1')
  };
});
vi.mock('next/headers');

describe('POST /api/public/customer/reschedule', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cookies).mockReturnValue(Promise.resolve({
      get: vi.fn().mockReturnValue({ value: '11999999999' }),
    }) as any);
    vi.mocked(rateLimitCustomerReschedule).mockReturnValue(true);
    vi.mocked(rescheduleCustomerAppointment).mockResolvedValue({ ok: true });
  });

  it('deve retornar 401 se o cookie grx_client_portal_phone estiver ausente', async () => {
    vi.mocked(cookies).mockReturnValue(Promise.resolve({
      get: vi.fn().mockReturnValue(undefined),
    }) as any);

    const req = new NextRequest('http://localhost/api/public/customer/reschedule', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: 'app-1',
        phone: '11999999999',
        date: '2026-10-10',
        time: '14:00',
        serviceId: 'srv-1',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(rescheduleCustomerAppointment).not.toHaveBeenCalled();
  });

  it('deve retornar 403 se o telefone do body divergir do cookie', async () => {
    const req = new NextRequest('http://localhost/api/public/customer/reschedule', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: 'app-1',
        phone: '11888888888',
        date: '2026-10-10',
        time: '14:00',
        serviceId: 'srv-1',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(rescheduleCustomerAppointment).not.toHaveBeenCalled();
  });

  it('deve retornar 200 quando o cookie bate com o body e a remarcação é bem-sucedida', async () => {
    const req = new NextRequest('http://localhost/api/public/customer/reschedule', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: 'app-1',
        phone: '11999999999',
        date: '2026-10-10',
        time: '14:00',
        serviceId: 'srv-1',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(rescheduleCustomerAppointment).toHaveBeenCalledWith(expect.objectContaining({
      appointmentId: 'app-1',
      phone: '11999999999',
      date: '2026-10-10',
      time: '14:00',
      serviceId: 'srv-1',
    }));
  });
});
