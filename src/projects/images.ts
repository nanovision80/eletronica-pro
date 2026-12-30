import { marked, type Token } from 'marked';

/** Endereço completo de uma imagem da internet, ou nulo se for relativo ou de outro tipo. */
export function webImage(href: string): string | null {
  try {
    const url = new URL(href.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** Imagens da internet citadas no texto, sem repetir. */
export function imageUrls(markdown: string): string[] {
  const found = new Set<string>();
  const add = (href: string) => {
    const url = webImage(href);
    if (url) found.add(url);
  };
  marked.walkTokens(marked.lexer(markdown), (t: Token) => {
    if (t.type === 'image') add(t.href as string);
    if (t.type === 'html') for (const m of (t.raw as string).matchAll(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) add((m[1] ?? m[2]!).replace(/&amp;/g, '&'));
  });
  return [...found];
}
