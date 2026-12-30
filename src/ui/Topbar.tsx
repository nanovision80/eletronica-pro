import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { BackupInfo } from '../domain/api';
import { describe, isLow } from '../domain/component';
import { plural } from '../domain/text';
import { Icon } from './icons';
import { useApi, useStock } from './store';

const MONTH = 30 * 864e5;
const SHOWN = 5;

function Search() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void navigate(`/estoque?q=${encodeURIComponent(query.trim())}`);
    // A partir daqui, a busca continua no campo da própria lista.
    setQuery('');
  };
  return (
    <form className="global-search" role="search" onSubmit={submit}>
      <button type="submit" aria-label="Buscar"><Icon name="search" /></button>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar componentes, projetos ou documentação…"
        aria-label="Buscar em tudo" autoComplete="off" enterKeyHint="search" />
    </form>
  );
}

/** Avisos que pedem ação: peças no limite e cópia de segurança pendente. */
function Notices() {
  const { items, lowLimit } = useStock();
  const backup = useApi<BackupInfo>('/api/backup').data;
  const { key } = useLocation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const low = items.filter((c) => isLow(c, lowLimit)).sort((a, b) => a.quantity - b.quantity);
  const copy = Boolean(backup?.changedSinceDownload) && items.length > 0 && (!backup?.lastDownload || Date.now() - Date.parse(backup.lastDownload) > MONTH);
  const total = low.length + Number(copy);

  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="notices" ref={box}>
      <button ref={button} type="button" className="bell" aria-expanded={open} aria-label={total ? plural(total, 'aviso', 'avisos') : 'Nenhum aviso'} onClick={() => setOpen(!open)}>
        <Icon name="bell" />
        {total > 0 && <span className="count" aria-hidden="true">{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <section className="notices-list" aria-label="Avisos">
          <h2>Avisos</h2>
          {!total && <p className="muted">Nada pendente.</p>}
          {copy && (
            <Link to="/dados" className="notice warn">
              <span>As cópias diárias ficam no mesmo disco do programa. Baixe uma cópia completa e guarde em outro lugar.</span>
            </Link>
          )}
          {low.length > 0 && (
            <>
              <h3>Peças acabando</h3>
              <ul className="list">
                {low.slice(0, SHOWN).map((c) => <li key={c.id}><Link to={`/estoque/${c.id}`}>{describe(c)}</Link><span className="mono">{c.quantity} un.</span></li>)}
              </ul>
              {low.length > SHOWN && <Link to="/estoque?disp=acabando">Ver todas ({low.length})</Link>}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function User() {
  const { userName, ready } = useStock();
  if (!ready) return null;
  return (
    <Link className="user" to="/dados" aria-label={userName ? `${userName}, abrir configurações` : 'Definir seu nome nas configurações'}>
      <span className="avatar">{userName ? [...userName][0]!.toUpperCase() : <Icon name="user" />}</span>
      <span className="name">{userName || 'Definir nome'}</span>
    </Link>
  );
}

export const Topbar = () => (
  <header className="topbar">
    <Search />
    <Notices />
    <User />
  </header>
);
