import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapBarber, listBarbers, findBarber, type RawBarber } from './barbers';
import * as core from './core';

vi.mock('./core', () => ({
  admin: vi.fn(),
  fail: vi.fn((err, msg) => {
    throw new Error(msg);
  }),
}));

describe('Domain: Barbers Repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mapBarber', () => {
    it('deve mapear snake_case (avatar_url) para camelCase (avatarUrl) e preservar campos', () => {
      const raw: RawBarber = {
        id: 'senna',
        name: 'Studio Senna',
        slug: 'senna',
        email: 'senna@example.com',
        phone: '11999999999',
        avatar_url: 'https://example.com/avatar.png',
        active: true,
      };

      const mapped = mapBarber(raw);

      expect(mapped).toEqual({
        id: 'senna',
        name: 'Studio Senna',
        slug: 'senna',
        email: 'senna@example.com',
        phone: '11999999999',
        avatarUrl: 'https://example.com/avatar.png',
        active: true,
      });
    });

    it('deve lidar com campos nulos e opcionais corretamente', () => {
      const raw: RawBarber = {
        id: 'barber-2',
        name: 'Novo Profissional',
        slug: 'novo-profissional',
        email: null,
        phone: null,
        avatar_url: null,
        active: false,
      };

      const mapped = mapBarber(raw);

      expect(mapped.avatarUrl).toBeNull();
      expect(mapped.email).toBeNull();
      expect(mapped.phone).toBeNull();
      expect(mapped.active).toBe(false);
    });
  });

  describe('listBarbers', () => {
    it('deve listar barbeiros ordenados por nome', async () => {
      const mockRawList: RawBarber[] = [
        {
          id: 'barber-2',
          name: 'Novo Profissional',
          slug: 'novo-profissional',
          email: null,
          phone: null,
          avatar_url: null,
          active: true,
        },
        {
          id: 'senna',
          name: 'Studio Senna',
          slug: 'senna',
          email: 'senna@example.com',
          phone: null,
          avatar_url: null,
          active: true,
        },
      ];

      const chain: any = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: mockRawList, error: null }),
      };

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn().mockReturnValue(chain),
      } as any);

      const result = await listBarbers();

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('barber-2');
      expect(result[1].id).toBe('senna');
      expect(chain.order).toHaveBeenCalledWith('name');
    });

    it('deve disparar erro quando a query do banco falha', async () => {
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: null, error: new Error('DB Error') }),
      };

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn().mockReturnValue(chain),
      } as any);

      await expect(listBarbers()).rejects.toThrow('Erro ao listar barbeiros');
    });
  });

  describe('findBarber', () => {
    it('deve encontrar barbeiro por id', async () => {
      const mockRaw: RawBarber = {
        id: 'senna',
        name: 'Studio Senna',
        slug: 'senna',
        email: 'senna@example.com',
        phone: null,
        avatar_url: null,
        active: true,
      };

      const chain: any = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: mockRaw, error: null }),
      };

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn().mockReturnValue(chain),
      } as any);

      const result = await findBarber('senna');

      expect(result).not.toBeNull();
      expect(result?.id).toBe('senna');
      expect(chain.eq).toHaveBeenCalledWith('id', 'senna');
    });

    it('deve retornar null se barbeiro não for encontrado', async () => {
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };

      vi.mocked(core.admin).mockReturnValue({
        from: vi.fn().mockReturnValue(chain),
      } as any);

      const result = await findBarber('inexistente');

      expect(result).toBeNull();
    });
  });
});
