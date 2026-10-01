import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { getBirthdaysToday } from '@/lib/db/repositories/clients';
import { safeNotify } from '@/lib/db/repositories/core';

vi.mock('@/lib/db/repositories/clients');
vi.mock('@/lib/db/repositories/core');

describe('GET /api/cron/birthdays', () => {
  const CRON_SECRET = 'segredo-cron-123';
  
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = CRON_SECRET;
  });

  it('deve retornar 200 {sent: 0, errors: 0} e não disparar push quando não houver aniversariantes', async () => {
    vi.mocked(getBirthdaysToday).mockResolvedValue([]);
    
    const req = new Request('http://localhost/api/cron/birthdays', {
      headers: { 'Authorization': `Bearer ${CRON_SECRET}` }
    });
    const res = await GET(req);
    
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, errors: 0 });
    expect(safeNotify).not.toHaveBeenCalled();
  });

  it('deve disparar notificações isoladas e retornar contagem exata (2 aniversariantes)', async () => {
    vi.mocked(getBirthdaysToday).mockResolvedValue([
      { id: 'cli-1', name: 'João', phone: '123' } as any,
      { id: 'cli-2', name: 'Maria', phone: '456' } as any,
    ]);
    vi.mocked(safeNotify).mockResolvedValue();
    
    const req = new Request('http://localhost/api/cron/birthdays', {
      headers: { 'Authorization': `Bearer ${CRON_SECRET}` }
    });
    const res = await GET(req);
    
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 2, errors: 0 });
    expect(safeNotify).toHaveBeenCalledTimes(2);
  });

  it('deve processar sem estourar 500 mesmo se um disparo falhar (1 envio, 1 erro)', async () => {
    vi.mocked(getBirthdaysToday).mockResolvedValue([
      { id: 'cli-1', phone: '1' } as any,
      { id: 'cli-errou', phone: '2' } as any,
    ]);
    
    vi.mocked(safeNotify)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Push Provider Timeout'));

    const req = new Request('http://localhost/api/cron/birthdays', {
      headers: { 'Authorization': `Bearer ${CRON_SECRET}` }
    });
    const res = await GET(req);
    
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 1, errors: 1 });
  });

  it('deve retornar 401 Unauthorized se o Authorization header estiver ausente', async () => {
    const req = new Request('http://localhost/api/cron/birthdays'); 
    const res = await GET(req);
    
    expect(res.status).toBe(401);
    expect(getBirthdaysToday).not.toHaveBeenCalled();
  });

  it('deve retornar 401 Unauthorized se o Authorization for inválido', async () => {
    const req = new Request('http://localhost/api/cron/birthdays', {
      headers: { 'Authorization': `Bearer HACKER` }
    });
    const res = await GET(req);
    
    expect(res.status).toBe(401);
    expect(getBirthdaysToday).not.toHaveBeenCalled();
  });
});
