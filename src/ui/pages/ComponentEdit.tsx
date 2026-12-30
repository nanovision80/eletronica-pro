import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { isType, typeDef } from '../../domain/catalog';
import { describe, emptyDraft, identityKey, toDraft, type Component } from '../../domain/component';
import { uid } from '../../domain/text';
import { ComponentForm } from '../ComponentForm';
import { Icon } from '../icons';
import { usePanels } from '../panels';
import { Part } from '../Part';
import { formatDay, PageHead } from '../parts';
import { useStock } from '../store';

/** Volta para onde a pessoa estava, com os mesmos filtros; aberto direto pelo endereço, vai para `fallback`. */
function useLeave(fallback: string) {
  const navigate = useNavigate();
  const { key } = useLocation();
  return () => void (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1));
}

/** Pergunta antes de sair da tela, por link, botão voltar ou fechamento da aba, com algo digitado e não salvo. */
function useUnsaved() {
  const dirty = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('Descartar o que foi preenchido?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return useCallback((value: boolean) => { dirty.current = value; }, []);
}

/** O erro de uma gravação aparece junto do formulário e não deve seguir para a próxima tela. */
function useClearError() {
  const { clearError } = useStock();
  const clear = useRef(clearError);
  clear.current = clearError;
  useEffect(() => () => clear.current(), []);
}

function Recent() {
  const { items } = useStock();
  const panels = usePanels();
  const recent = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  if (!recent.length) return null;
  return (
    <section className="card">
      <div className="card-head">
        <h2><Icon name="clock" />Últimos componentes cadastrados</h2>
        <Link to="/estoque">Ver todos <Icon name="next" /></Link>
      </div>
      <table className="recent">
        <thead><tr><th scope="col">Nome</th><th scope="col">Tipo</th><th scope="col" className="c-encapsulamento">Encapsulamento</th><th scope="col">Cadastrado em</th><th scope="col" className="c-acoes">Ações</th></tr></thead>
        <tbody>
          {recent.map((c) => {
            const name = describe(c);
            return (
              <tr key={c.id}>
                <td className="c-nome"><Part item={c} /><span>{name}</span></td>
                <td className="c-tipo"><span className="badge info">{typeDef(c.type).label}</span></td>
                <td className="c-encapsulamento">{c.package && <span className="badge">{c.package}</span>}</td>
                <td className="c-data"><Icon name="calendar" /> {formatDay(c.createdAt)}</td>
                <td className="c-acoes">
                  <Link className="tool" to={`/estoque/${c.id}`} aria-label={`Detalhes de ${name}`}><Icon name="eye" /></Link>
                  <Link className="tool" to={`/estoque/${c.id}/editar`} aria-label={`Editar ${name}`}><Icon name="pencil" /></Link>
                  <button type="button" className="tool bad" aria-label={`Excluir ${name}`} onClick={() => void panels.remove(c)}><Icon name="trash" /></button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function NewComponent() {
  const stock = useStock();
  const panels = usePanels();
  const [params] = useSearchParams();
  const type = params.get('tipo') ?? '';
  const leave = useLeave('/estoque');
  const onDirty = useUnsaved();
  useClearError();
  const [initial] = useState(() => emptyDraft(isType(type) ? type : ''));
  return (
    <>
      <PageHead icon="chip" title="Cadastrar componente" sub="Adicione um novo componente ao seu estoque.">
        <button type="button" onClick={leave}><Icon name="back" />Voltar</button>
      </PageHead>
      <ComponentForm
        page
        title="Cadastrar componente"
        mode="novo"
        initial={initial}
        others={stock.items}
        onDirty={onDirty}
        onSubmit={async (draft, action) => {
          const ok = await stock.commit([{ id: uid(), source: '', draft, include: true, ...(action ? { action } : {}) }], 'cadastro');
          if (ok) onDirty(false);
          return ok;
        }}
        onClose={() => {
          panels.notify('Componente salvo.');
          leave();
        }}
      />
      <Recent />
    </>
  );
}

export function EditComponent() {
  const { id = '' } = useParams();
  const stock = useStock();
  const panels = usePanels();
  const leave = useLeave(`/estoque/${id}`);
  const onDirty = useUnsaved();
  useClearError();
  // A peça fica como estava ao abrir: se mudar em outro aparelho, o servidor recusa e avisa.
  const [item, setItem] = useState<Component | null>(null);
  const latest = useRef(stock);
  latest.current = stock;
  useEffect(() => {
    let live = true;
    setItem(null);
    // Cliques em + e − ainda não enviados mudariam a versão do item com o formulário aberto.
    void latest.current.flush(id).then((saved) => live && setItem(saved ?? latest.current.items.find((c) => c.id === id) ?? null));
    return () => { live = false; };
  }, [id]);
  if (!item) {
    return stock.items.some((c) => c.id === id) ? <p className="muted" aria-busy="true">Carregando…</p> : (
      <div className="empty">
        <h1>Componente não encontrado</h1>
        <p>Ele pode ter sido excluído ou juntado a outro item igual.</p>
        <Link className="button" to="/estoque">Ver os componentes</Link>
      </div>
    );
  }
  return (
    <>
      <PageHead icon="chip" title="Editar componente" sub={describe(item)}>
        <button type="button" onClick={leave}><Icon name="back" />Voltar</button>
      </PageHead>
      <ComponentForm
        key={item.id}
        page
        title="Editar componente"
        mode="editar"
        initial={toDraft(item)}
        // Um item já mantido separado de propósito não volta a perguntar ao ser editado.
        others={stock.items.filter((c) => c.id !== item.id && identityKey(c) !== identityKey(item))}
        onDirty={onDirty}
        onSubmit={async (draft, action) => {
          const ok = await stock.edit(item, draft, action);
          if (ok) onDirty(false);
          return ok;
        }}
        onClose={() => {
          panels.notify('Alterações salvas.');
          leave();
        }}
      />
    </>
  );
}
