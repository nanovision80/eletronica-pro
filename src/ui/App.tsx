import { lazy, Suspense, useLayoutEffect } from 'react';
import { createBrowserRouter, Link, NavLink, Route, RouterProvider, Routes, useLocation, useNavigationType } from 'react-router';
import { Bulb, Icon, Logo, type IconName } from './icons';
import { EditComponent, NewComponent } from './pages/ComponentEdit';
import { DataPage } from './pages/Data';
import { Datasheets } from './pages/Datasheets';
import { Detail } from './pages/Detail';
import { Home } from './pages/Home';
import { Inventory } from './pages/Inventory';
import { ProjectPage, Projects } from './pages/Projects';
import { PanelProvider, usePanels } from './panels';
import { StockProvider, useStock } from './store';
import { Topbar } from './Topbar';

const TheoryIndex = lazy(() => import('./pages/Theory').then((m) => ({ default: m.TheoryIndex })));
const TheoryArticle = lazy(() => import('./pages/Theory').then((m) => ({ default: m.TheoryArticle })));

/** Endereço, ícone, nome e o nome curto, usado onde não cabe o completo. */
const MENU: [string, IconName, string, string][] = [
  ['/', 'home', 'Início', 'Início'], ['/estoque', 'chip', 'Componentes', 'Peças'], ['/projetos', 'folder', 'Projetos', 'Projetos'],
  ['/datasheets', 'book', 'Documentação', 'Docs'], ['/teoria', 'cap', 'Teoria', 'Teoria'], ['/dados', 'gear', 'Configurações', 'Ajustes'],
];
const FORM = /^\/estoque\/(novo|[^/]+\/editar)$/;

function Menu() {
  return (
    <nav className="nav" aria-label="Principal">
      <Link to="/" className="brand"><Logo /><strong>EletrônicaPro</strong><span>Cadastre · Documente · Desenvolva</span></Link>
      <ul>
        {MENU.map(([to, icon, label, short]) => (
          <li key={to}><NavLink to={to} end={to === '/'}><Icon name={icon} /><span className="full">{label}</span><span className="short">{short}</span></NavLink></li>
        ))}
      </ul>
      <aside className="promo" aria-label="Teoria">
        <Bulb />
        <strong>Entenda cada peça</strong>
        <p>Artigos, simulações e calculadoras para os seus projetos.</p>
        <Link className="button primary" to="/teoria">Saiba mais <Icon name="next" /></Link>
      </aside>
    </nav>
  );
}

function Shell() {
  const stock = useStock();
  const panels = usePanels();
  const { pathname } = useLocation();
  const action = useNavigationType();
  // Tela nova começa do alto; ao voltar, o navegador devolve a posição anterior.
  useLayoutEffect(() => {
    if (action !== 'POP') window.scrollTo(0, 0);
  }, [pathname, action]);
  return (
    <>
      <Menu />
      <div className="page">
        <Topbar />
        <main className="shell">
          {stock.offline && <div className="notice bad" role="alert"><p>{stock.offline}</p><button type="button" onClick={() => void stock.refresh()}>Tentar de novo</button></div>}
          {stock.error && !panels.isOpen && !FORM.test(pathname) && <div className="notice bad" role="alert"><p>{stock.error}</p><button type="button" onClick={stock.clearError}>Fechar aviso</button></div>}
          {stock.ready ? (
            <Suspense fallback={<p className="muted" aria-busy="true">Carregando…</p>}><Routes>
              <Route path="/" element={<Home />} />
              <Route path="/estoque" element={<Inventory />} />
              <Route path="/estoque/novo" element={<NewComponent />} />
              <Route path="/estoque/:id" element={<Detail />} />
              <Route path="/estoque/:id/editar" element={<EditComponent />} />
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
        <footer className="credits">
          <span><strong>EletrônicaPro</strong> © {new Date().getFullYear()}. Todos os direitos reservados.</span>
          <span>Feito com <span className="heart" aria-label="amor" role="img">♥</span> para a comunidade de eletrônica</span>
        </footer>
      </div>
    </>
  );
}

// Roteador de dados: é ele que permite perguntar antes de sair de um formulário preenchido.
const router = createBrowserRouter([{
  path: '*',
  element: <StockProvider><PanelProvider><Shell /></PanelProvider></StockProvider>,
}]);

export const App = () => <RouterProvider router={router} />;
