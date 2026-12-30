import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ComponentType } from '../domain/catalog';
import { describe, emptyDraft, identityKey, toDraft, type Component } from '../domain/component';
import type { Row } from '../domain/review';
import { uid } from '../domain/text';
import { toMarkdown } from '../io/markdown';
import { ComponentForm } from './ComponentForm';
import { copyText, Dialog, download, today } from './parts';
import { Review } from './Review';
import { useStock } from './store';

type Panel =
  | { kind: 'new'; type?: ComponentType }
  | { kind: 'edit'; item: Component }
  | { kind: 'batch' }
  | { kind: 'markdown' }
  | { kind: 'import'; rows: Row[] };

interface Panels {
  open: (panel: Panel) => void;
  isOpen: boolean;
  remove: (item: Component) => Promise<boolean>;
}
const PanelContext = createContext<Panels | null>(null);
export const usePanels = () => useContext(PanelContext)!;

function MarkdownDialog({ onClose }: { onClose: () => void }) {
  const { items } = useStock();
  const text = useMemo(() => toMarkdown(items), [items]);
  const [status, setStatus] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    setStatus((await copyText(text, area.current!)) ? 'Copiado.' : 'O navegador bloqueou a cópia. O texto está selecionado: copie por ele.');
  };
  return (
    <Dialog title="Exportar em Markdown" onClose={onClose} className="sheet">
      <div className="dialog-body">
        <p className="muted">Catálogo completo, sem considerar a busca ou os filtros. Cole no Claude Code para desenvolver projetos.</p>
        <textarea ref={area} className="mono" rows={18} readOnly value={text} aria-label="Conteúdo em Markdown" />
      </div>
      <footer className="dialog-foot">
        <span role="status" className="hint">{status}</span>
        <button type="button" onClick={() => download(`estoque-${today()}.md`, text, 'text/markdown')}>Baixar .md</button>
        <button type="button" className="primary" autoFocus onClick={() => void copy()}>Copiar</button>
      </footer>
    </Dialog>
  );
}

export function PanelProvider({ children }: { children: ReactNode }) {
  const stock = useStock();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [deleted, setDeleted] = useState<Component | null>(null);
  const timer = useRef(0);
  const close = () => setPanel(null);

  const value = useMemo<Panels>(
    () => ({
      open(next) {
        if (next.kind !== 'edit') return setPanel(next);
        // Cliques em + e − ainda não enviados mudariam a versão do item com o formulário aberto.
        void stock.flush(next.item.id).then((saved) => setPanel({ kind: 'edit', item: saved ?? next.item }));
      },
      isOpen: panel !== null,
      async remove(item) {
        const ok = await stock.remove(item.id);
        if (ok) {
          setDeleted(item);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setDeleted(null), 10_000);
        }
        return ok;
      },
    }),
    [panel, stock],
  );

  const { items } = stock;
  const editing = panel?.kind === 'edit' ? panel.item : undefined;
  return (
    <PanelContext value={value}>
      {children}
      {deleted && (
        <div className="toast" role="status">
          <span>{describe(deleted)} excluído.</span>
          <button type="button" onClick={async () => { if (await stock.restore(deleted.id)) setDeleted(null); }}>Desfazer</button>
        </div>
      )}
      {panel?.kind === 'new' && (
        <ComponentForm
          title="Novo componente"
          mode="novo"
          initial={emptyDraft(panel.type)}
          others={items}
          onSubmit={(draft, action) => stock.commit([{ id: uid(), source: '', draft, include: true, ...(action ? { action } : {}) }], 'cadastro')}
          onClose={close}
        />
      )}
      {editing && (
        <ComponentForm
          title="Editar componente"
          mode="editar"
          initial={toDraft(editing)}
          // Um item já mantido separado de propósito não volta a perguntar ao ser editado.
          others={items.filter((c) => c.id !== editing.id && identityKey(c) !== identityKey(editing))}
          onSubmit={(draft, action) => stock.edit(editing, draft, action)}
          onClose={close}
        />
      )}
      {panel?.kind === 'batch' && <Review title="Cadastrar em lote" stock={items} onSave={(rows) => stock.commit(rows, 'cadastro')} onClose={close} />}
      {panel?.kind === 'import' && (
        <Review title="Conferir importação" initialRows={panel.rows} stock={items} onSave={(rows) => stock.commit(rows, 'importação')} onClose={close} />
      )}
      {panel?.kind === 'markdown' && <MarkdownDialog onClose={close} />}
    </PanelContext>
  );
}
