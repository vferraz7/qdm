import { describe, expect, it } from 'vitest';
import { carregarConfig } from '../../src/config/config.js';

const URL_OK = 'postgres://qdm:qdm@localhost:5432/qdm';

describe('carregarConfig', () => {
  it('lê os valores e aplica os padrões', () => {
    expect(carregarConfig({ DATABASE_URL: URL_OK })).toEqual({
      DATABASE_URL: URL_OK,
      PORT: 3000,
      NODE_ENV: 'development',
    });
  });

  it('converte PORT de texto', () => {
    expect(carregarConfig({ DATABASE_URL: URL_OK, PORT: '8080' }).PORT).toBe(8080);
  });

  it('aceita postgresql:// também', () => {
    const url = 'postgresql://u:p@db:5432/x';
    expect(carregarConfig({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it('sem DATABASE_URL, a mensagem cita a variável', () => {
    expect(() => carregarConfig({})).toThrow(/DATABASE_URL/);
  });

  it('rejeita URL que não é do postgres', () => {
    expect(() => carregarConfig({ DATABASE_URL: 'mysql://u@h/db' })).toThrow(/DATABASE_URL/);
    expect(() => carregarConfig({ DATABASE_URL: 'não é url' })).toThrow(/DATABASE_URL/);
  });

  it.each(['abc', '0', '70000', '3.5'])('rejeita PORT=%s', (porta) => {
    expect(() => carregarConfig({ DATABASE_URL: URL_OK, PORT: porta })).toThrow(/PORT/);
  });

  it('rejeita NODE_ENV desconhecido', () => {
    expect(() => carregarConfig({ DATABASE_URL: URL_OK, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('a mensagem é em português e lista todas as variáveis inválidas', () => {
    expect(() => carregarConfig({ PORT: 'x' })).toThrow(
      /Configuração inválida.*DATABASE_URL.*PORT/s,
    );
  });
});
