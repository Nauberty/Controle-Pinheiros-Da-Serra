import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { LayoutDashboard, Lock, Tent, LogOut, Settings as SettingsIcon, Trophy, Users, Wallet, type LucideIcon } from 'lucide-react';
import { connect, disconnect, useData } from './data/store';
import { createLocalBackend } from './data/localBackend';
import { cloudEnabled, createCloudBackend, getMyAccess, logout, watchAuth } from './data/cloud';
import { COLLECTIONS, REGULAR_COLLECTIONS } from './types';
import { requestPersistentStorage } from './lib/backup';
import { ConfirmHost, Toasts, toast } from './components/ui';
import Login from './components/Login';
import InstallPrompt from './components/InstallPrompt';
import Dashboard from './pages/Dashboard';
import Pontuacao from './pages/Pontuacao';
import Tesouraria from './pages/Tesouraria';
import Membros from './pages/Membros';
import Configuracoes from './pages/Configuracoes';
import Campori from './pages/Campori';
import { navigate, parseHash, type Route } from './lib/router';
import UnitPage from './pages/UnitPage';


const NAV: { id: Route; label: string; short: string; icon: LucideIcon; executive?: boolean }[] = [
  { id: 'painel', label: 'Painel', short: 'Painel', icon: LayoutDashboard, executive: true },
  { id: 'unidades', label: 'Unidades', short: 'Unidades', icon: Trophy },
  { id: 'campori', label: 'Atividades Campori', short: 'Campori', icon: Tent },
  { id: 'tesouraria', label: 'Tesouraria', short: 'Caixa', icon: Wallet, executive: true },
  { id: 'membros', label: 'Controle de Membros', short: 'Membros', icon: Users, executive: true },
  { id: 'configuracoes', label: 'Configurações', short: 'Ajustes', icon: SettingsIcon, executive: true },
];

function readRoute(): { route: Route; param?: string } {
  const { route, param } = parseHash();
  return NAV.some((n) => n.id === route) ? { route: route as Route, param } : { route: 'painel' };
}

export default function App() {
  const [loc, setLoc] = useState(readRoute);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!cloudEnabled);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const onHash = () => {
      setLoc(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!cloudEnabled) {
      requestPersistentStorage(); // evita que o navegador apague os dados locais
      connect(createLocalBackend());
      return;
    }
    return watchAuth(async (u) => {
      setDenied(false);
      if (!u) {
        disconnect();
        setUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const access = await getMyAccess(u.email ?? '');
        if (!access) {
          setDenied(true);
        } else {
          const role = access.role ?? 'regular';
          const allowed = role === 'executiva' ? COLLECTIONS : REGULAR_COLLECTIONS;
          connect(createCloudBackend(allowed), u.email ?? undefined, role);
        }
      } catch {
        setDenied(true);
      }
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  if (!authReady)
    return (
      <div className="splash">
        <div className="loader" />
      </div>
    );
  if (cloudEnabled && !user) return <Login />;
  if (denied)
    return (
      <div className="splash">
        <div className="login-card" style={{ marginTop: 70 }}>
          <img src="./logo.png" alt="" />
          <h1>Acesso pendente</h1>
          <p className="muted" style={{ margin: '12px 0 20px' }}>
            O e-mail <b>{user?.email}</b> ainda não foi liberado. Use o login da Diretoria Executiva ou da Diretoria Regular.
          </p>
          <button className="btn" onClick={() => logout()}>
            Sair
          </button>
        </div>
      </div>
    );

  return <Shell route={loc.route} param={loc.param} user={user} />;
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

function Shell({ route: wanted, param, user }: { route: Route; param?: string; user: User | null }) {
  const data = useData();
  const online = useOnline();
  useEffect(() => {
    const onErr = (e: Event) => toast((e as CustomEvent<string>).detail, true);
    window.addEventListener('pinheiros:write-error', onErr);
    return () => window.removeEventListener('pinheiros:write-error', onErr);
  }, []);
  const cloudOnline = data.mode === 'cloud' && online;
  const locked = (n: (typeof NAV)[number]) => !!n.executive && !data.isExecutive;
  const nav = NAV.filter((n) => !locked(n));
  // diretoria regular não abre telas exclusivas da executiva
  const route = nav.some((n) => n.id === wanted) ? wanted : nav[0].id;
  const go = (n: (typeof NAV)[number]) =>
    locked(n) ? toast(`🔒 ${n.label}: acesso exclusivo da Diretoria Executiva`, true) : navigate(n.id);
  const Page = { painel: Dashboard, unidades: Pontuacao, campori: Campori, tesouraria: Tesouraria, membros: Membros, configuracoes: Configuracoes }[route];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src="./logo.png" alt="Logo Pinheiros da Serra" />
          <div>
            <div className="brand-name">{data.settings.clubName}</div>
            <div className="brand-sub">Painel de Controle</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={`nav-item ${route === n.id ? 'active' : ''} ${locked(n) ? 'locked' : ''}`}
              onClick={() => go(n)}
              aria-disabled={locked(n)}
              title={locked(n) ? 'Acesso exclusivo da Diretoria Executiva' : undefined}
            >
              <n.icon />
              <span className="grow">{n.label}</span>
              {locked(n) && <Lock className="lock" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="copyright">© {new Date().getFullYear()} Pinheiros da Serra · Todos os direitos reservados</span>
          <span className="sync-pill">
            <span className={`sync-dot ${cloudOnline ? 'on' : data.mode === 'cloud' ? 'offline' : ''}`} />
            {data.mode !== 'cloud' ? 'Modo local (este navegador)' : online ? 'Sincronizado online' : 'Sem internet · salvo no aparelho'}
          </span>
          {user && (
            <>
              <span className="user" title={user.email ?? ''}>
                {user.email}
                <br />
                <span style={{ color: 'var(--sand-300)' }}>
                  Diretoria {data.isExecutive ? 'executiva' : 'regular'}
                </span>
              </span>
              <button className="link-btn" onClick={() => logout()}>
                <LogOut size={14} /> Sair
              </button>
            </>
          )}
        </div>
      </aside>

      <main className="main">
        {/* No celular: barra do topo + menu. No app instalado o menu fica embaixo;
            no navegador ele fica logo abaixo do topo, para não ficar escondido atrás
            da barra de endereço do Safari/Chrome. */}
        <div className="mobile-head">
        <header className="topbar">
          <img src="./logo.png" alt="" />
          <div className="grow">
            <div className="brand-name">{data.settings.clubName}</div>
          </div>
          <span
            className={`sync-dot ${cloudOnline ? 'on' : data.mode === 'cloud' ? 'offline' : ''}`}
            title={cloudOnline ? 'Online' : data.mode === 'cloud' ? 'Sem internet' : 'Local'}
          />
          {user && (
            <button className="icon-btn" style={{ color: '#fff' }} onClick={() => logout()} aria-label="Sair">
              <LogOut />
            </button>
          )}
        </header>
          <nav className="bottom-nav">
            {NAV.map((n) => (
              <button
                key={n.id}
                className={`${route === n.id ? 'active' : ''} ${locked(n) ? 'locked' : ''}`}
                onClick={() => go(n)}
                aria-disabled={locked(n)}
              >
                {locked(n) ? <Lock /> : <n.icon />}
                {n.short}
              </button>
            ))}
          </nav>
        </div>

        {data.mode === 'cloud' && !online && (
          <div className="offline-bar">
            Sem internet. Tudo o que você lançar fica salvo no aparelho e será enviado sozinho quando a conexão voltar.
          </div>
        )}

        {data.error ? (
          <div className="page">
            <div className="notice danger">{data.error}</div>
            {user && (
              <button className="btn" style={{ marginTop: 16 }} onClick={() => logout()}>
                <LogOut /> Sair
              </button>
            )}
          </div>
        ) : !data.ready ? (
          <div className="page" style={{ paddingTop: 80 }}>
            <div className="loader dark" />
          </div>
        ) : (
          route === 'unidades' && param ? <UnitPage data={data} user={user} unitId={param} /> : <Page data={data} user={user} />
        )}
      </main>


      <Toasts />
      <ConfirmHost />
      <InstallPrompt />
    </div>
  );
}
