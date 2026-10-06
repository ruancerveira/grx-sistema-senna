import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { listActivePlans } from '@/lib/db/repo';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db/repo');

describe('GET /api/public/plans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve chamar listActivePlans sem barberId se omitido na query', async () => {
    vi.mocked(listActivePlans).mockResolvedValue([
      { id: 'p1', name: 'Plano 1', description: '', price: 50, cutsPerMonth: null, benefits: [], active: true, customPrice: false, createdAt: '' },
    ]);

    const req = new NextRequest('http://localhost/api/public/plans');
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(listActivePlans).toHaveBeenCalledWith(undefined);
  });

  it('deve passar barberId para listActivePlans quando presente na query string', async () => {
    vi.mocked(listActivePlans).mockResolvedValue([
      { id: 'p2', name: 'Plano Will', description: '', price: 60, cutsPerMonth: null, benefits: [], active: true, customPrice: false, createdAt: '' },
    ]);

    const req = new NextRequest('http://localhost/api/public/plans?barberId=barber-2');
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(listActivePlans).toHaveBeenCalledWith('barber-2');
  });
});
