import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProjectDetail } from '../domain/api';
import type { ComponentType } from '../domain/catalog';
import { describe, emptyDraft, identityKey, toDraft, type Component } from '../domain/component';
import type { Row } from '../domain/review';
import { uid } from '../domain/text';
import { toMarkdown } from '../io/markdown';
import type { LineResult } from '../projects/match';
import { ComponentForm } from './ComponentForm';
import { DatasheetForm, type DatasheetDraft } from './DatasheetForm';
import { copyText, Dialog, download, today } from './parts';
import { BuildDialog, ChooseDialog, ImportProjects } from './projectDialogs';
import { Review } from './Review';
import { useStock } from './store';

type Panel =
  | { kind: 'new'; type?: ComponentType }
  | { kind: 'edit'; item: Component }
  | { kind: 'batch' }
  | { kind: 'markdown' }
  | { kind: 'import'; rows: Row[] }
  | { kind: 'projects'; files: File[] }
  | { kind: 'choose'; project: string; line: LineResult }
  | { kind: 'build'; project: ProjectDetail }
  | { kind: 'datasheet'; draft: DatasheetDraft };

interface Panels {
  open: (panel: Panel) => void;
  isOpen: boolean;
  remove: (item: Component) => Promise<boolean>;
  /** Aviso curto no pé da tela, com um "Desfazer" opcional. */
  notify: (text: string, undo?: () => Promise<boolean>) => void;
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
  const [toast, setToast] = useState<{ text: string; undo?: (() => Promise<boolean>) | undefined } | null>(null);
  const timer = useRef(0);
  const close = () => setPanel(null);

  const notify = useCallback((text: string, undo?: () => Promise<boolean>) => {
    setToast({ text, undo });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 10_000);
  }, []);

  const value = useMemo<Panels>(
    () => ({
      notify,
      open(next) {
        if (next.kind !== 'edit') return setPanel(next);
        // Cliques em + e − ainda não enviados mudariam a versão do item com o formulário aberto.
        void stock.flush(next.item.id).then((saved) => setPanel({ kind: 'edit', item: saved ?? next.item }));
      },
      isOpen: panel !== null,
      async remove(item) {
        const ok = await stock.remove(item.id);
        if (ok) notify(`${describe(item)} excluído.`, () => stock.restore(item.id));
        return ok;
      },
    }),
    [panel, stock, notify],
  );

  const { items } = stock;
  const editing = panel?.kind === 'edit' ? panel.item : undefined;
  return (
    <PanelContext value={value}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={async () => { if (await toast.undo!()) setToast(null); }}>Desfazer</button>}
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
      {panel?.kind === 'projects' && <ImportProjects files={panel.files} onClose={close} />}
      {panel?.kind === 'choose' && <ChooseDialog project={panel.project} line={panel.line} onClose={close} />}
      {panel?.kind === 'build' && <BuildDialog project={panel.project} onClose={close} />}
      {panel?.kind === 'datasheet' && <DatasheetForm draft={panel.draft} onClose={close} />}
      {panel?.kind === 'markdown' && <MarkdownDialog onClose={close} />}
    </PanelContext>
  );
}
