import type { SearchSite } from '../domain/api';

const DEFAULTS: SearchSite[] = [
  { name: 'Octopart', url: 'https://octopart.com/search?q={q}' },
  { name: 'AllDatasheet', url: 'https://www.alldatasheet.com/view.jsp?Searchword={q}' },
  { name: 'Mouser', url: 'https://br.mouser.com/c/?q={q}' },
  { name: 'DigiKey', url: 'https://www.digikey.com.br/pt/products/result?keywords={q}' },
  { name: 'Google', url: 'https://www.google.com/search?q={q}%20datasheet%20filetype%3Apdf' },
];

/** "buscas" do config.json: `[{ "nome": "...", "endereco": "https://...{q}" }]`. Ausente, vale a lista padrão. */
export function readSearches(value: unknown): SearchSite[] {
  if (value === undefined) return DEFAULTS;
  if (!Array.isArray(value)) throw new Error('"buscas" deve ser uma lista');
  return value.map((v: unknown, i) => {
    const { nome, endereco } = (v ?? {}) as { nome?: unknown; endereco?: unknown };
    if (typeof nome !== 'string' || !nome.trim() || typeof endereco !== 'string' || !/^https?:\/\/.*\{q\}/.test(endereco)) {
      throw new Error(`o item ${i + 1} de "buscas" precisa de "nome" e de "endereco" com http:// ou https:// e {q} no lugar da referência`);
    }
    return { name: nome.trim(), url: endereco };
  });
}
