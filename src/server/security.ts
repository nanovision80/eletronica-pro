import os from 'node:os';
import type { MiddlewareHandler } from 'hono';

const IP = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;

/**
 * Sem login, o risco é um site qualquer, aberto no navegador de alguém da casa, conversar com este servidor.
 * - O nome no endereço precisa ser conhecido: impede que um domínio alheio aponte para este IP (DNS rebinding).
 * - Gravar exige um cabeçalho próprio e a mesma origem: outros sites não conseguem enviar nenhum dos dois.
 */
export function guard(names: string[]): MiddlewareHandler {
  const host = os.hostname().toLowerCase();
  const allowed = new Set(['localhost', host, ...['local', 'lan', 'home', 'home.arpa'].map((s) => `${host}.${s}`), ...names.map((n) => n.toLowerCase())]);

  return async (c, next) => {
    const header = c.req.header('host')?.toLowerCase() ?? '';
    const name = header.replace(/:\d+$/, '');
    if (!allowed.has(name) && !IP.test(name)) {
      return c.text(`Endereço não autorizado: ${name}\n\nPara usar este nome, acrescente-o em "nomes" no arquivo dados/config.json e reinicie.`, 403);
    }
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('origin');
      const site = c.req.header('sec-fetch-site');
      const sameOrigin = !origin || origin.replace(/^https?:\/\//, '').toLowerCase() === header;
      if (c.req.header('x-estoque') !== '1' || !sameOrigin || (site && site !== 'same-origin' && site !== 'none')) {
        return c.json({ message: 'Pedido recusado: ele não veio das telas do programa.' }, 403);
      }
    }
    await next();
    // PDFs e imagens trazem a própria política, ainda mais restrita.
    if (!c.res.headers.has('content-security-policy')) {
      c.header('Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    }
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Cross-Origin-Resource-Policy', 'same-origin');
  };
}
