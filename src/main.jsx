import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CirclePlus, LayoutList, Map as MapIcon, Search, Smartphone, User, X } from 'lucide-react';
import { api, mode } from './api.js';
import { categoryById } from './data.js';
import { readLocalValue, writeLocalValue } from './storage.js';
import { CpfGate } from './ui.jsx';
import InstallGuide from './InstallGuide.jsx';
import { isInstalled, phoneKind } from './install.js';
import BusinessForm from './pages/BusinessForm.jsx';
import City from './pages/City.jsx';
import EditPost from './pages/EditPost.jsx';
import MapPage from './pages/MapPage.jsx';
import Mine from './pages/Mine.jsx';
import Moderate from './pages/Moderate.jsx';
import { Privacy, Rules, Terms } from './pages/Legal.jsx';
import Mural from './pages/Mural.jsx';
import Post from './pages/Post.jsx';
import Publish from './pages/Publish.jsx';
import './styles.css';

// Addresses from the previous version keep working and are rewritten to the new ones.
function resolve(path) {
  if (path === '/' || ['/explorar', '/comunidade', '/pedidos'].includes(path)) return { page: 'mural', canonical: '/' };
  if (path === '/publicar' || path.startsWith('/publicar/') || path === '/oferecer-servico') return { page: 'publish', canonical: '/publicar' };
  if (path === '/meus' || path.startsWith('/perfil') || ['/respostas', '/notificacoes', '/favoritos'].includes(path)) return { page: 'mine', canonical: '/meus' };
  const editing = path.match(/^\/p\/([^/]+)\/editar$/);
  if (editing) return { page: 'edit', id: decodeURIComponent(editing[1]), canonical: path };
  const match = path.match(/^\/(?:p|publicacao)\/([^/]+)$/);
  if (match) return { page: 'post', id: decodeURIComponent(match[1]), canonical: `/p/${match[1]}` };
  if (path === '/nossa-cidade') return { page: 'city', canonical: path };
  if (path === '/mapa') return { page: 'map', canonical: path };
  const business = path.match(/^\/mapa\/cadastrar(?:\/([^/]+))?$/);
  if (business) return { page: 'business', id: business[1] ? decodeURIComponent(business[1]) : '', canonical: path };
  if (path === '/moderar') return { page: 'moderate', canonical: path };
  if (path === '/regras') return { page: 'rules', canonical: path };
  if (path === '/privacidade') return { page: 'privacy', canonical: path };
  if (path === '/termos') return { page: 'terms', canonical: path };
  return { page: 'notfound', canonical: path };
}

function initialFilter(name) {
  const value = new URLSearchParams(window.location.search).get(name) || '';
  return name === 'categoria' && !categoryById(value) ? '' : value;
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const route = resolve(path);
  const [user, setUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [cpfStatus, setCpfStatus] = useState('unknown');
  const [cpfVersion, setCpfVersion] = useState(0);
  const [unread, setUnread] = useState(0);
  const [isModerator, setIsModerator] = useState(false);
  const [category, setCategory] = useState(() => initialFilter('categoria'));
  const [query, setQuery] = useState(() => initialFilter('q'));
  const [searchOpen, setSearchOpen] = useState(() => Boolean(initialFilter('q')));
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(mode === 'broken' ? 'O aplicativo não está configurado: faltam a URL e a chave do Supabase.' : '');
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  // The "save to home screen" sheet: phones only, not once the app is on the home screen,
  // and on its own only the first time (the footer link opens it again).
  const [phone] = useState(() => isInstalled(window) ? null : phoneKind(navigator));
  const [showInstall, setShowInstall] = useState(false);
  const [updateWorker, setUpdateWorker] = useState(null);
  const updateRequested = useRef(false);

  function navigate(next) {
    window.history.pushState({}, '', next);
    setPath(window.location.pathname);
    window.scrollTo(0, 0);
  }

  // Canonical address, plus the mural's category and search so they survive reloads and sharing.
  useEffect(() => {
    const params = new URLSearchParams();
    if (route.page === 'mural' && category) params.set('categoria', category);
    if (route.page === 'mural' && query.trim()) params.set('q', query.trim());
    const search = route.page === 'mural' ? (params.toString() ? `?${params}` : '') : window.location.search;
    const next = `${route.canonical}${search}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState({}, '', next);
  }, [path, category, query]);

  useEffect(() => {
    const pop = () => setPath(window.location.pathname);
    const connection = () => setOnline(navigator.onLine);
    const install = event => { event.preventDefault(); setInstallPrompt(event); };
    const installed = () => { writeLocalValue('install-guide-seen', '1'); setInstallPrompt(null); setShowInstall(false); };
    const controllerChange = () => { if (updateRequested.current) window.location.reload(); };
    window.addEventListener('popstate', pop);
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    window.addEventListener('beforeinstallprompt', install);
    window.addEventListener('appinstalled', installed);
    // Give the page a moment to show itself before the sheet slides up.
    const firstVisit = phone && readLocalValue('install-guide-seen').value !== '1'
      ? window.setTimeout(() => setShowInstall(true), 2500) : 0;
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.addEventListener('controllerchange', controllerChange);
      navigator.serviceWorker.register('/sw.js').then(registration => {
        if (registration.waiting && navigator.serviceWorker.controller) setUpdateWorker(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdateWorker(registration.waiting || worker);
          });
        });
      }).catch(() => {});
    }
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
      window.removeEventListener('beforeinstallprompt', install);
      window.removeEventListener('appinstalled', installed);
      window.clearTimeout(firstVisit);
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', controllerChange);
    };
  }, []);

  useEffect(() => {
    // Without Supabase settings there is no account to check; keep the configuration message.
    if (mode === 'broken') { setSessionReady(true); return undefined; }
    let active = true;
    api.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError('Não foi possível verificar sua conta.');
      else setUser(data);
      setSessionReady(true);
    });
    const unsubscribe = api.onSessionChange(next => setUser(next));
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user) { setCpfStatus('unknown'); return; }
    let active = true;
    setCpfStatus('loading');
    api.hasCpf().then(({ data, error: cpfError }) => {
      if (active) setCpfStatus(cpfError ? 'error' : data ? 'registered' : 'missing');
    });
    return () => { active = false; };
  }, [user?.id, cpfVersion]);

  useEffect(() => {
    if (!user) { setIsModerator(false); return undefined; }
    let active = true;
    api.isModerator().then(({ data }) => { if (active) setIsModerator(Boolean(data)); });
    return () => { active = false; };
  }, [user?.id]);

  async function refreshUnread() {
    if (!user) { setUnread(0); return; }
    const { data, error: countError } = await api.unreadCount();
    if (!countError) setUnread(data);
  }

  useEffect(() => {
    refreshUnread();
    if (!user) return undefined;
    const timer = window.setInterval(refreshUnread, 60000);
    window.addEventListener('focus', refreshUnread);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refreshUnread); };
  }, [user?.id]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function signIn() {
    const { error: signInError } = await api.signIn(`${window.location.pathname}${window.location.search}`);
    if (signInError) setError('Não foi possível entrar. Tente de novo.');
  }

  async function signOut() {
    const { error: signOutError } = await api.signOut();
    if (signOutError) setError('Não foi possível sair da conta.');
    else navigate('/');
  }

  const needsCpf = Boolean(user) && cpfStatus !== 'registered';
  const cpfGate = purpose => <CpfGate status={cpfStatus} purpose={purpose} navigate={navigate} onRetry={() => setCpfVersion(value => value + 1)}
    onRegistered={() => { setCpfStatus('registered'); setNotice('CPF confirmado. Agora você pode publicar e responder.'); }} />;
  const onCpfMissing = () => { setCpfStatus('missing'); setError('Confirme seu CPF para continuar.'); };
  const shared = { navigate, user, signIn, needsCpf, cpfGate, onCpfMissing, notify: setNotice, fail: setError };

  function toggleSearch() {
    if (searchOpen) { setSearchOpen(false); setQuery(''); return; }
    setSearchOpen(true);
    if (route.page !== 'mural') navigate('/');
  }

  function closeInstall() {
    writeLocalValue('install-guide-seen', '1');
    setShowInstall(false);
  }

  const activeTab = route.page === 'business' ? 'map' : route.page;
  const tabs = [
    { page: 'mural', path: '/', label: 'Mural', icon: LayoutList },
    { page: 'map', path: '/mapa', label: 'Mapa', icon: MapIcon },
    { page: 'publish', path: '/publicar', label: 'Publicar', icon: CirclePlus },
    { page: 'mine', path: '/meus', label: 'Meus', icon: User }
  ];

  return <div className="app">
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={() => navigate('/')} aria-label="Conecta Ponto, ir para o mural">
          <img src="/icon.svg" alt="" /><span><strong>Conecta</strong><b>Ponto</b></span>
        </button>
        <nav className="desktop-nav" aria-label="Navegação principal">
          {tabs.map(tab => <button key={tab.page} className={activeTab === tab.page ? 'active' : ''} onClick={() => navigate(tab.path)}>
            <tab.icon size={20} /> {tab.label}{tab.page === 'mine' && unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
          </button>)}
        </nav>
        <button className={`search-toggle ${searchOpen ? 'open' : ''}`} onClick={toggleSearch} aria-label={searchOpen ? 'Fechar busca' : 'Buscar no mural'} aria-expanded={searchOpen}>
          {searchOpen ? <X size={22} /> : <Search size={22} />}
        </button>
      </div>
      {/* The keyboard's search key closes the keyboard, so the results are visible. */}
      {searchOpen && <form className="search-bar" role="search" onSubmit={event => { event.preventDefault(); event.currentTarget.querySelector('input')?.blur(); }}>
        <Search size={20} aria-hidden="true" />
        <input autoFocus type="search" enterKeyHint="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="O que você procura? Ex.: queijo, carona, eletricista" aria-label="Buscar no mural" />
      </form>}
    </header>

    {mode === 'demo' && <div className="demo-bar">Demonstração: as publicações são exemplos. O que você fizer fica só neste aparelho.</div>}
    {!online && <div className="status-bar">Você está sem internet. Algumas coisas podem não carregar.</div>}
    {updateWorker && <div className="toast"><span>Tem uma versão nova do aplicativo.</span><button onClick={() => { updateRequested.current = true; updateWorker.postMessage({ type: 'SKIP_WAITING' }); }}>Atualizar</button></div>}
    {notice && <div className="toast" role="status"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Fechar"><X size={18} /></button></div>}
    {error && <div className="toast error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Fechar"><X size={18} /></button></div>}

    <main className="container">
      {mode === 'broken' ? null
        : !sessionReady && !['mural', 'rules', 'privacy', 'terms', 'city', 'map'].includes(route.page) ? <p className="loading">Carregando...</p>
          : route.page === 'mural' ? <Mural navigate={navigate} query={query} setQuery={setQuery} category={category} setCategory={setCategory} notify={setNotice} />
            : route.page === 'publish' ? <Publish {...shared} />
              : route.page === 'post' ? <Post key={route.id} id={route.id} {...shared} />
              : route.page === 'edit' ? <EditPost key={route.id} id={route.id} {...shared} />
                : route.page === 'mine' ? <Mine {...shared} signOut={signOut} cpfStatus={cpfStatus} refreshUnread={refreshUnread} isModerator={isModerator} />
                  : route.page === 'moderate' ? <Moderate {...shared} isModerator={isModerator} />
                  : route.page === 'rules' ? <Rules navigate={navigate} />
                  : route.page === 'privacy' ? <Privacy navigate={navigate} />
                  : route.page === 'terms' ? <Terms navigate={navigate} />
                  : route.page === 'city' ? <City navigate={navigate} />
                  : route.page === 'map' ? <MapPage navigate={navigate} isModerator={isModerator} notify={setNotice} fail={setError} />
                  : route.page === 'business' ? <BusinessForm key={route.id} id={route.id} {...shared} />
                    : <div className="page"><h1>Página não encontrada</h1><button className="primary-button" onClick={() => navigate('/')}>Ir para o mural</button></div>}

      <footer className="site-footer">
        <svg viewBox="0 0 240 14" aria-hidden="true"><path d="M0 7 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        <p>Feito em Ponto Chique, MG, à margem direita do Rio São Francisco.</p>
        <p className="muted">Um mural feito por moradores. Não é um site da Prefeitura.</p>
        <nav className="footer-links" aria-label="Sobre o mural">
          <button className="link-button" onClick={() => navigate('/nossa-cidade')}>Conheça a cidade</button>
          <button className="link-button" onClick={() => navigate('/regras')}>Regras</button>
          <button className="link-button" onClick={() => navigate('/privacidade')}>Privacidade</button>
          <button className="link-button" onClick={() => navigate('/termos')}>Termos</button>
          {phone && <button className="link-button" onClick={() => setShowInstall(true)}><Smartphone size={16} /> Instalar no celular</button>}
        </nav>
      </footer>

    </main>

    {showInstall && phone && <InstallGuide kind={phone} installPrompt={installPrompt}
      onInstall={async () => {
        await installPrompt.prompt();
        const { outcome } = await installPrompt.userChoice;
        setInstallPrompt(null);
        if (outcome === 'accepted') closeInstall();
      }}
      onClose={closeInstall} />}

    <nav className="bottom-nav" aria-label="Navegação principal">
      {tabs.map(tab => <button key={tab.page} className={`${activeTab === tab.page ? 'active' : ''} ${tab.page === 'publish' ? 'publish-tab' : ''}`} onClick={() => navigate(tab.path)}>
        <span className="tab-icon"><tab.icon size={tab.page === 'publish' ? 28 : 24} />{tab.page === 'mine' && unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</span>
        <span>{tab.label}</span>
      </button>)}
    </nav>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
