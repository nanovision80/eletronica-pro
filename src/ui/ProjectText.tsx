// Exibe o texto do projeto. O arquivo pode vir de qualquer lugar, então só passa o que está nas listas abaixo.
import createDOMPurify from 'dompurify';
import { marked } from 'marked';
import { useEffect, useRef } from 'react';
import type { ProjectDetail } from '../domain/api';
import { webImage } from '../projects/images';
import { projectText } from '../projects/markdown';

type Images = ProjectDetail['images'];

const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'a', 'img', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'code', 'kbd', 'samp', 'var',
  'em', 'i', 'strong', 'b', 'del', 's', 'ins', 'u', 'sub', 'sup', 'small', 'mark', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'div', 'span', 'figure', 'figcaption', 'details', 'summary', 'input',
];
const ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'align', 'colspan', 'rowspan', 'width', 'height', 'start', 'type', 'checked', 'open'];

let images: Images = {};
const purify = createDOMPurify(window);
// As trocas ocorrem aqui, antes de o conteúdo entrar na página: depois, o navegador já teria pedido as imagens.
purify.addHook('afterSanitizeAttributes', (el) => {
  if (el.nodeName === 'IMG') {
    const src = el.getAttribute('src') ?? '';
    if (src.startsWith('data:')) return;
    const url = webImage(src);
    const state = url ? images[url] : undefined;
    if (state && 'local' in state) {
      el.setAttribute('src', state.local);
      el.setAttribute('loading', 'lazy');
      return;
    }
    el.removeAttribute('src');
    el.setAttribute('data-src', url ?? '');
    el.setAttribute('data-why', !url ? 'imagem não incluída no arquivo' : !state || 'error' in state ? (state?.error ?? 'imagem não copiada') : 'copiando a imagem…');
  }
  if (el.nodeName === 'A') {
    if (/^(https?|mailto):/i.test(el.getAttribute('href') ?? '')) {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    } else el.removeAttribute('href');
  }
  if (el.nodeName === 'INPUT') {
    // Só as caixas das listas de tarefas, sem ação.
    if (el.getAttribute('type') === 'checkbox') el.setAttribute('disabled', '');
    else el.remove();
  }
});

function render(markdown: string, current: Images): DocumentFragment {
  images = current;
  const html = marked.parse(projectText(markdown), { async: false, gfm: true });
  const dom = purify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, RETURN_DOM_FRAGMENT: true }) ?? document.createDocumentFragment();
  for (const img of dom.querySelectorAll('img[data-why]')) {
    const url = img.getAttribute('data-src')!;
    const text = img.getAttribute('alt') || url || 'Imagem';
    const box = Object.assign(document.createElement('span'), { className: 'no-image' });
    // Uma imagem que já está dentro de um link não ganha outro.
    if (url && !img.closest('a')) box.append(Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text }));
    else box.append(text);
    box.append(` (${img.getAttribute('data-why')!.replace(/\.$/, '')})`);
    img.replaceWith(box);
  }
  for (const table of dom.querySelectorAll('table')) {
    const scroll = Object.assign(document.createElement('div'), { className: 'scroll' });
    table.replaceWith(scroll);
    scroll.append(table);
  }
  return dom;
}

export default function ProjectText({ markdown, images: current }: { markdown: string; images: Images }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current!.replaceChildren(render(markdown, current)), [markdown, current]);
  return <div ref={box} className="md" />;
}
