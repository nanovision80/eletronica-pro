import type { ReactNode } from 'react';

const TOKEN = /\*\*(.+?)\*\*|`(.+?)`|([A-Za-zβτλ])_([\wÀ-ú]+(?:-up|\((?:on|th)\))?)/g;

/** Texto com `**negrito**` e subscrito `V_F`. */
export function rich(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? <strong key={m.index}>{rich(m[1])}</strong> : m[2] ? <code key={m.index}>{m[2]}</code> : <span key={m.index} className="nowrap">{m[3]}<sub>{m[4]}</sub></span>);
    at = m.index + m[0].length;
  }
  out.push(text.slice(at));
  return out;
}

export const Formulas = ({ items }: { items: readonly (readonly [string, string])[] }) => (
  <dl className="formulas">{items.map(([f, text]) => <div key={f}><dt>{rich(f)}</dt><dd>{rich(text)}</dd></div>)}</dl>
);
