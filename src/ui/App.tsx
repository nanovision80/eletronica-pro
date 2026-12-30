import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router';
import { DataPage } from './pages/Data';
import { Datasheets } from './pages/Datasheets';
import { Detail } from './pages/Detail';
import { Home } from './pages/Home';
import { Inventory } from './pages/Inventory';
import { ProjectPage, Projects } from './pages/Projects';
import { PanelProvider, usePanels } from './panels';
import { StockProvider, useStock } from './store';

const TheoryIndex = lazy(() => import('./pages/Theory').then((m) => ({ default: m.TheoryIndex })));
const TheoryArticle = lazy(() => import('./pages/Theory').then((m) => ({ default: m.TheoryArticle })));

const MENU: [string, string][] = [
  ['/', 'Início'], ['/estoque', 'Estoque'], ['/projetos', 'Projetos'], ['/datasheets', 'Datasheets'], ['/teoria', 'Teoria'], ['/dados', 'Dados'],
];

function Shell() {
  const stock = useStock();
  const panels = usePanels();
  return (
    <>
      <nav className="nav" aria-label="Principal">
        <strong>Estoque de componentes</strong>
        <ul>{MENU.map(([to, label]) => <li key={to}><NavLink to={to} end={to === '/'}>{label}</NavLink></li>)}</ul>
      </nav>
      <main className="shell">
        {stock.offline && <div className="notice bad" role="alert"><p>{stock.offline}</p><button type="button" onClick={() => void stock.refresh()}>Tentar de novo</button></div>}
        {stock.error && !panels.isOpen && <div className="notice bad" role="alert"><p>{stock.error}</p><button type="button" onClick={stock.clearError}>Fechar aviso</button></div>}
        {stock.ready ? (
          <Suspense fallback={<p className="muted" aria-busy="true">Carregando…</p>}><Routes>
            <Route path="/" element={<Home />} />
            <Route path="/estoque" element={<Inventory />} />
            <Route path="/estoque/:id" element={<Detail />} />
            <Route path="/projetos" element={<Projects />} />
            <Route path="/projetos/:id" element={<ProjectPage />} />
            <Route path="/datasheets" element={<Datasheets />} />
            <Route path="/teoria" element={<TheoryIndex />} />
            <Route path="/teoria/:tipo" element={<TheoryArticle />} />
            <Route path="/dados" element={<DataPage />} />
            <Route path="*" element={<div className="empty"><h1>Página não encontrada</h1><Link className="button" to="/">Ir para o início</Link></div>} />
          </Routes></Suspense>
        ) : !stock.offline && <p className="muted" aria-busy="true">Carregando…</p>}
      </main>
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <StockProvider>
        <PanelProvider>
          <Shell />
        </PanelProvider>
      </StockProvider>
    </BrowserRouter>
  );
}
