import { FIELDS, TYPES } from '../domain/catalog';
import { compareByValue, describe, listSpecs, type Component } from '../domain/component';
import { compareByType } from '../search/search';
import { plural } from '../domain/text';

/** Impede que o conteúdo quebre a tabela ou vire HTML e formatação. */
function cell(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\|`*[\]]/g, '\\$&')
    .replace(/&(?=[#\w]+;)/g, '&amp;')
    .replace(/</g, '&lt;');
}

type Column = { title: string; value: (c: Component) => string };

function table(columns: Column[], items: Component[]): string[] {
  const used = columns.filter((col) => col.title === 'Qtd' || items.some((c) => col.value(c)));
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`.replace(/ {2,}/g, ' ');
  return [
    row(used.map((c) => c.title)),
    `|${used.map((c) => (c.title === 'Qtd' ? '---:' : '---')).join('|')}|`,
    ...items.map((c) => row(used.map((col) => cell(col.value(c))))),
  ];
}

const extrasText = (c: Component) => c.extras.map((e) => `${e.name}: ${e.value}`).join('; ');

const TAIL: Column[] = [
  { title: 'Outros dados', value: extrasText },
  { title: 'Encapsulamento', value: (c) => c.package },
  { title: 'Datasheet', value: (c) => c.datasheetUrl },
  { title: 'Observações', value: (c) => c.notes },
];

export function toMarkdown(items: Component[], date = new Date()): string {
  const inStock = items.filter((c) => c.quantity > 0);
  const out = items.filter((c) => c.quantity === 0).sort(compareByType);
  const units = (list: Component[]) => plural(list.reduce((n, c) => n + c.quantity, 0), 'unidade', 'unidades');
  const count = (list: Component[]) => plural(list.length, 'item', 'itens');
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

  const summary = `Gerado em ${day}. ${count(inStock)}, ${units(inStock)}.`;
  const lines = ['# Estoque de componentes', '', out.length ? `${summary} Esgotados: ${out.length}.` : summary];

  for (const def of TYPES) {
    const group = inStock.filter((c) => c.type === def.id).sort(compareByValue);
    if (!group.length) continue;
    const columns: Column[] = [
      { title: 'Referência', value: (c) => c.reference },
      ...def.fields.map((f) => ({
        title: FIELDS[f.key]!.label,
        value: (c: Component) => listSpecs(c).find((s) => s.key === f.key)?.text ?? '',
      })),
      ...TAIL,
      { title: 'Qtd', value: (c) => String(c.quantity) },
    ];
    lines.push('', `## ${def.plural} (${count(group)}, ${units(group)})`, '', ...table(columns, group));
  }

  if (out.length) {
    lines.push('', `## Esgotados (${count(out)})`, '', 'Peças cadastradas, mas sem unidades disponíveis.', '');
    lines.push(...out.map((c) => `- ${cell([describe(c), extrasText(c)].filter(Boolean).join('; '))}`));
  }
  return `${lines.join('\n')}\n`;
}
