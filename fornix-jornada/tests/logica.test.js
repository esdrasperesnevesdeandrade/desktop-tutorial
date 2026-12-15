import { describe, it, expect } from 'vitest';
import { distanciaMetros, dentroDaArea } from '../src/lib/geo.js';
import { sobrepoe, conflitosDe, idsEmConflito, validarPlantao } from '../src/lib/escala.js';
import { calcularRepasse, horasTrabalhadas, repasseParaCsv } from '../src/lib/repasse.js';

describe('geo', () => {
  it('mede ~111 km por grau de latitude', () => {
    const d = distanciaMetros({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeGreaterThan(111000);
    expect(d).toBeLessThan(111400);
  });
  it('respeita o raio da unidade', () => {
    const unidade = { lat: -1.4558, lng: -48.4902, raio_m: 150 };
    expect(dentroDaArea({ lat: -1.4559, lng: -48.4903 }, unidade).dentro).toBe(true);
    expect(dentroDaArea({ lat: -1.47, lng: -48.4902 }, unidade).dentro).toBe(false);
  });
});

const p = (id, prof, inicio, fim, extra = {}) => ({ id, profissional_id: prof, unidade_id: 'u1', inicio, fim, status: 'agendado', ...extra });

describe('escala', () => {
  it('detecta sobreposição, mas não plantões encostados', () => {
    expect(sobrepoe(p(1, 'a', '2026-12-01T07:00', '2026-12-01T19:00'), p(2, 'a', '2026-12-01T18:00', '2026-12-02T06:00'))).toBe(true);
    expect(sobrepoe(p(1, 'a', '2026-12-01T07:00', '2026-12-01T19:00'), p(2, 'a', '2026-12-01T19:00', '2026-12-02T07:00'))).toBe(false);
  });
  it('só acusa conflito do mesmo profissional e ignora cancelados', () => {
    const lista = [
      p(1, 'a', '2026-12-01T07:00', '2026-12-01T19:00'),
      p(2, 'b', '2026-12-01T07:00', '2026-12-01T19:00'),
      p(3, 'a', '2026-12-01T10:00', '2026-12-01T12:00', { status: 'cancelado' }),
    ];
    expect(conflitosDe(p(9, 'a', '2026-12-01T12:00', '2026-12-01T20:00'), lista).map((x) => x.id)).toEqual([1]);
    expect([...idsEmConflito(lista)]).toEqual([]);
  });
  it('valida dados obrigatórios e duração', () => {
    expect(validarPlantao(p(1, 'a', '2026-12-01T19:00', '2026-12-01T07:00'), [])).toContain('O fim precisa ser depois do início.');
    expect(validarPlantao(p(1, 'a', '2026-12-01T07:00', '2026-12-02T09:00'), [])).toContain('Um plantão não pode passar de 24 horas.');
    expect(validarPlantao(p(1, 'a', '2026-12-01T07:00', '2026-12-01T19:00'), [])).toEqual([]);
  });
});

describe('repasse', () => {
  const profissionais = [{ id: 'a', nome: 'Ana', categoria: 'Médico', valor_hora: 100 }];
  const plantoes = [
    p('x', 'a', '2026-11-01T07:00:00', '2026-11-01T19:00:00'),
    p('y', 'a', '2026-11-02T07:00:00', '2026-11-02T19:00:00'),
    p('z', 'a', '2026-10-30T07:00:00', '2026-10-30T19:00:00'),
  ];
  const registros = [
    { plantao_id: 'x', tipo: 'entrada', registrado_em: '2026-11-01T06:55:00' },
    { plantao_id: 'x', tipo: 'saida', registrado_em: '2026-11-01T19:30:00' },
    { plantao_id: 'y', tipo: 'entrada', registrado_em: '2026-11-02T07:00:00' },
  ];
  it('paga no máximo as horas da escala e marca plantão sem saída como pendente', () => {
    const r = calcularRepasse({ mes: '2026-11', profissionais, plantoes, registros });
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0].plantoes).toBe(2);
    expect(r.linhas[0].confirmados).toBe(1);
    expect(r.linhas[0].pendentes.map((x) => x.id)).toEqual(['y']);
    expect(r.linhas[0].horas).toBe(12);
    expect(r.total).toBe(1200);
  });
  it('sem saída não há horas trabalhadas', () => {
    expect(horasTrabalhadas(plantoes[1], registros)).toBeNull();
  });
  it('gera CSV com vírgula decimal', () => {
    const csv = repasseParaCsv(calcularRepasse({ mes: '2026-11', profissionais, plantoes, registros }));
    expect(csv.split('\n')[1]).toContain('"1200,00"');
  });
});
