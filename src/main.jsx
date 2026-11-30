import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, Bell, BriefcaseBusiness, CalendarDays, CarFront,
  ChevronDown, ChevronRight, CirclePlus, Compass, Heart, House, MapPin, Megaphone,
  MessageCircle, Search, Share2, ShieldCheck, Sprout, Star, Store, Tag, UsersRound, Wrench, X
} from 'lucide-react';
import { categories, demoListings, filterListings, normalizeWhatsApp, validateListing } from './data';
import { demoSummary, isRateable, rankedListings } from './ratings';
import { createPublicationUrl, createWhatsAppUrl } from './sharing';
import { readLocalValue, readPublicationDraft, removeLocalValue, writeLocalValue } from './storage';
import { configurationError, supabase } from './supabase';
import './styles.css';

const icons = { Store, Wrench, Sprout, CarFront, BriefcaseBusiness, Tag, CalendarDays, UsersRound, Megaphone };
const categoryById = id => categories.find(category => category.id === id);
const fromDatabase = row => ({ ...row, subtitle: row.subtitle || categoryById(row.category)?.name, image: null });
const getRoute = () => window.location.pathname;
const isDemo = !supabase && !configurationError;
const emptyDemo = { favorites: [], publications: [], interested: [], activity: [], ratings: {} };

function loadDemo() {
  const stored = readLocalValue('conecta-demo');
  if (stored.error) return { data: emptyDemo, error: true };
  if (!stored.value) return { data: emptyDemo, error: false };
  try {
    const data = JSON.parse(stored.value);
    if (!data || !['favorites', 'publications', 'interested', 'activity'].every(key => Array.isArray(data[key]))) throw new Error('Invalid demo data');
    if (data.ratings !== undefined && (!data.ratings || Array.isArray(data.ratings) || typeof data.ratings !== 'object' || Object.values(data.ratings).some(value => !Number.isInteger(value) || value < 1 || value > 5))) throw new Error('Invalid demo ratings');
    return { data: { ...data, ratings: data.ratings || {} }, error: false };
  } catch {
    return { data: emptyDemo, error: true };
  }
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [initialDemo] = useState(() => isDemo ? loadDemo() : { data: emptyDemo, error: false });
  const [initialDraft] = useState(readPublicationDraft);
  const [initialInstallDismissed] = useState(() => readLocalValue('install-dismissed'));
  const [demo, setDemo] = useState(initialDemo.data);
  const [listings, setListings] = useState(supabase || configurationError ? [] : demoListings);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState(configurationError
    ? 'Configuração incompleta: informe a URL e a chave pública do Supabase.'
    : initialDemo.error
      ? 'Não foi possível ler os dados da demonstração salvos neste aparelho.'
      : initialDraft.error
        ? 'Não foi possível ler o rascunho salvo neste aparelho.'
        : initialInstallDismissed.error
          ? 'Não foi possível ler as preferências salvas neste aparelho.'
          : '');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [session, setSession] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [summaries, setSummaries] = useState({});
  const [topListings, setTopListings] = useState([]);
  const [serviceListings, setServiceListings] = useState([]);
  const [serviceLoading, setServiceLoading] = useState(false);
  const [serviceHasMore, setServiceHasMore] = useState(false);
  const [serviceFailed, setServiceFailed] = useState(false);
  const serviceRequest = useRef(0);
  const [directListing, setDirectListing] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [ratingStatus, setRatingStatus] = useState(isDemo ? 'ready' : 'loading');
  const [selectedRating, setSelectedRating] = useState(0);
  const [ownRating, setOwnRating] = useState(0);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingSaving, setRatingSaving] = useState(false);
  const ratingsRequest = useRef(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showInstall, setShowInstall] = useState(initialInstallDismissed.value !== '1');
  const [updateWorker, setUpdateWorker] = useState(null);
  const updateRequested = useRef(false);
  const [form, setForm] = useState(initialDraft.value);
  const [formErrors, setFormErrors] = useState({});
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [whatsApp, setWhatsApp] = useState('');
  const [saving, setSaving] = useState(false);

  function navigate(path, { preserveScroll = false } = {}) {
    window.history.pushState({}, '', path);
    setRoute(getRoute());
    if (!preserveScroll) window.scrollTo(0, 0);
  }

  function saveDemo(next) {
    const result = writeLocalValue('conecta-demo', JSON.stringify(next));
    if (result.error) {
      setError('Não foi possível salvar neste aparelho. Verifique o armazenamento do navegador.');
      return false;
    }
    setDemo(next);
    return true;
  }

  useEffect(() => {
    const pop = () => setRoute(getRoute());
    const connection = () => setOnline(navigator.onLine);
    const install = event => { event.preventDefault(); setInstallPrompt(event); };
    const controllerChange = () => {
      if (!updateRequested.current) return;
      updateRequested.current = false;
      window.location.reload();
    };
    window.addEventListener('popstate', pop);
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    window.addEventListener('beforeinstallprompt', install);
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.addEventListener('controllerchange', controllerChange);
      navigator.serviceWorker.register('/sw.js').then(registration => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          setUpdateWorker(registration.waiting);
          setNotice('Uma nova versão está disponível.');
        }
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateWorker(registration.waiting || worker);
              setNotice('Uma nova versão está disponível.');
            }
          });
        });
      }).catch(() => setNotice('Não foi possível ativar o acesso offline.'));
    }
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
      window.removeEventListener('beforeinstallprompt', install);
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', controllerChange);
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError) setError('Não foi possível verificar sua sessão.');
      else setSession(data.session);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    supabase.from('publications').select('id,title,description,category,type,location,created_at,author_id,contact_whatsapp').eq('status', 'active').order('created_at', { ascending: false }).limit(100)
      .then(({ data, error: fetchError }) => {
        if (!active) return;
        if (fetchError) setError('Não foi possível carregar as publicações. Tente novamente mais tarde.');
        else setListings(data.map(fromDatabase));
        setLoading(false);
      });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !session) { setFavorites([]); return; }
    let active = true;
    supabase.from('favorites').select('publication_id').then(({ data, error: fetchError }) => {
      if (!active) return;
      if (fetchError) setError('Não foi possível carregar seus favoritos.');
      else setFavorites(data.map(item => item.publication_id));
    });
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    const hasDraft = Boolean(form.title || form.description || form.category || form.location);
    const result = hasDraft
      ? writeLocalValue('publication-draft', JSON.stringify(form))
      : removeLocalValue('publication-draft');
    if (result.error) setError('Não foi possível salvar o rascunho neste aparelho. Verifique o armazenamento do navegador.');
  }, [form]);
  const visibleListings = useMemo(() => {
    if (isDemo) return [...demo.publications, ...listings];
    const entries = [...listings];
    for (const entry of [...topListings, ...serviceListings]) if (!entries.some(existing => existing.id === entry.id)) entries.push(entry);
    if (directListing && !entries.some(entry => entry.id === directListing.id)) entries.push(directListing);
    return entries;
  }, [demo.publications, listings, topListings, serviceListings, directListing]);
  const ratingSummaries = useMemo(() => isDemo
    ? Object.fromEntries(visibleListings.filter(isRateable).map(entry => [entry.id, demoSummary(entry, demo.ratings[entry.id])]))
    : ratingStatus === 'ready' ? summaries : Object.fromEntries(visibleListings.filter(isRateable).map(entry => [entry.id, { status: ratingStatus }])),
  [visibleListings, demo.ratings, summaries, ratingStatus]);
  const savedFavorites = isDemo ? demo.favorites : favorites;
  const filtered = useMemo(() => filterListings(!isDemo && category === 'servicos' ? serviceListings : visibleListings, category, query), [visibleListings, serviceListings, category, query]);
  const featured = isDemo ? rankedListings(visibleListings.filter(entry => !entry.localOnly), ratingSummaries).slice(0, 4) : ratingStatus === 'ready' ? topListings : [];
  const item = route.startsWith('/publicacao/') ? visibleListings.find(entry => entry.id === decodeURIComponent(route.split('/')[2])) : null;
  const onHome = route === '/';
  const onExplore = route === '/explorar';
  const onPublish = route === '/publicar';
  const onServicePublish = route === '/oferecer-servico';
  const onProfile = route === '/perfil';
  const onNotifications = route === '/notificacoes';
  const onFavorites = route === '/favoritos';
  const onCity = route === '/nossa-cidade';
  const knownRoute = onHome || onExplore || onPublish || onServicePublish || onProfile || onNotifications || onFavorites || onCity || route.startsWith('/publicacao/');

  async function loadServices(offset) {
    const request = ++serviceRequest.current;
    setServiceLoading(true);
    const { data, error: serviceError } = await supabase.from('publications')
      .select('id,title,description,category,type,location,created_at,author_id,contact_whatsapp')
      .eq('category', 'servicos').eq('status', 'active')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 24);
    if (request !== serviceRequest.current) return;
    setServiceLoading(false);
    if (serviceError) { setServiceFailed(true); setError('Não foi possível carregar os serviços. Tente novamente.'); return; }
    const page = data.map(fromDatabase);
    setServiceFailed(false);
    setServiceListings(previous => offset === 0 ? page : [...previous, ...page.filter(entry => !previous.some(existing => existing.id === entry.id))]);
    setServiceHasMore(page.length === 25);
  }

  useEffect(() => {
    if (!supabase || !onExplore || category !== 'servicos') return;
    setServiceListings([]); setServiceHasMore(false); setServiceFailed(false);
    loadServices(0);
    return () => { serviceRequest.current += 1; };
  }, [onExplore, category]);

  useEffect(() => {
    if (!supabase || loading || !route.startsWith('/publicacao/')) { setDetailLoading(false); return; }
    const id = decodeURIComponent(route.split('/')[2]);
    if (listings.some(entry => entry.id === id) || topListings.some(entry => entry.id === id) || directListing?.id === id) { setDetailLoading(false); return; }
    let active = true;
    setDetailLoading(true);
    supabase.from('publications').select('id,title,description,category,type,location,created_at,author_id,contact_whatsapp').eq('id', id).maybeSingle()
      .then(({ data, error: detailError }) => {
        if (!active) return;
        if (detailError) setError('Não foi possível carregar esta publicação.');
        else setDirectListing(data ? fromDatabase(data) : null);
        setDetailLoading(false);
      });
    return () => { active = false; };
  }, [route, listings, topListings, directListing, loading]);

  async function refreshRatings(entries) {
    const request = ++ratingsRequest.current;
    setRatingStatus('loading');
    const ids = entries.filter(isRateable).map(entry => entry.id);
    const [summaryResult, topResult] = await Promise.all([
      ids.length ? supabase.from('publication_rating_summaries').select('id,rating_count,rating_total').in('id', ids) : Promise.resolve({ data: [], error: null }),
      supabase.from('publication_rating_summaries').select('id,title,description,category,type,location,created_at,author_id,rating_count,rating_total,contact_whatsapp').gt('rating_count', 0).order('rank_score', { ascending: false }).order('rating_count', { ascending: false }).order('id').limit(4)
    ]);
    if (request !== ratingsRequest.current) return true;
    if (summaryResult.error || topResult.error) { setRatingStatus('error'); setError('Não foi possível carregar as avaliações. Verifique a conexão e a configuração do banco de dados.'); return false; }
    const combined = [...summaryResult.data, ...topResult.data];
    setSummaries(Object.fromEntries(combined.map(row => [row.id, { count: row.rating_count, total: row.rating_total }])));
    setTopListings(topResult.data.map(fromDatabase));
    setRatingStatus('ready');
    return true;
  }

  useEffect(() => {
    if (supabase && !loading) refreshRatings([...listings, ...serviceListings, ...(directListing ? [directListing] : [])]);
  }, [listings, serviceListings, directListing, loading]);

  useEffect(() => {
    setSelectedRating(0);
    setOwnRating(0);
    if (!item || !isRateable(item)) { setRatingLoading(false); return; }
    if (isDemo) {
      const rating = demo.ratings[item.id] || 0;
      setSelectedRating(rating);
      setOwnRating(rating);
      setRatingLoading(false);
      return;
    }
    if (!supabase || !session) { setRatingLoading(false); return; }
    let active = true;
    setRatingLoading(true);
    supabase.from('publication_ratings').select('stars').eq('publication_id', item.id).eq('user_id', session.user.id).maybeSingle()
      .then(({ data, error: ratingError }) => {
        if (!active) return;
        if (ratingError) setError('Não foi possível carregar sua avaliação.');
        else { setSelectedRating(data?.stars || 0); setOwnRating(data?.stars || 0); }
        setRatingLoading(false);
      });
    return () => { active = false; };
  }, [item?.id, session?.user.id, demo.ratings]);

  async function submitRating(event) {
    event.preventDefault();
    if (!item || !isRateable(item) || !Number.isInteger(selectedRating) || selectedRating < 1 || selectedRating > 5) { setError('Escolha de 1 a 5 estrelas para avaliar.'); return; }
    if (isDemo) {
      if (item.localOnly) { setNotice('Você não pode avaliar seu próprio exemplo.'); return; }
      if (saveDemo({ ...demo, ratings: { ...demo.ratings, [item.id]: selectedRating } })) setNotice('Avaliação de teste salva só neste aparelho.');
      return;
    }
    if (!session) { setNotice('Entre na sua conta para avaliar.'); return; }
    setRatingSaving(true);
    const { error: saveError } = await supabase.rpc('save_publication_rating', { target_id: item.id, rating: selectedRating });
    if (saveError) { setError('Não foi possível salvar sua avaliação. Você não pode avaliar seu próprio anúncio.'); setRatingSaving(false); return; }
    setOwnRating(selectedRating);
    if (await refreshRatings([...listings, ...serviceListings, item])) setNotice('Sua avaliação foi salva. Obrigado!');
    else setNotice('Sua avaliação foi salva, mas não foi possível atualizar as notas na tela.');
    setRatingSaving(false);
  }

  async function removeRating() {
    if (!item || !ownRating) return;
    if (isDemo) {
      const ratings = { ...demo.ratings };
      delete ratings[item.id];
      if (saveDemo({ ...demo, ratings })) setNotice('Sua avaliação de teste foi retirada deste aparelho.');
      return;
    }
    if (!session) { setNotice('Entre na sua conta para retirar sua avaliação.'); return; }
    setRatingSaving(true);
    const { error: deleteError } = await supabase.from('publication_ratings').delete().eq('publication_id', item.id).eq('user_id', session.user.id);
    if (deleteError) { setError('Não foi possível retirar sua avaliação.'); setRatingSaving(false); return; }
    setOwnRating(0);
    setSelectedRating(0);
    if (await refreshRatings([...listings, ...serviceListings, item])) setNotice('Sua avaliação foi retirada.');
    else setNotice('Sua avaliação foi retirada, mas não foi possível atualizar as notas na tela.');
    setRatingSaving(false);
  }

  function explore(selected = '', search = '', { preserveScroll = false } = {}) {
    setCategory(selected); setQuery(search);
    if (!preserveScroll || route !== '/explorar') navigate('/explorar', { preserveScroll });
  }

  async function signIn() {
    if (!supabase) { setNotice('O login não está disponível na demonstração. Configure o Supabase para continuar.'); return; }
    const redirect = onServicePublish ? '/oferecer-servico' : '/perfil';
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${redirect}` } });
    if (authError) setError('Não foi possível entrar. Verifique a configuração de autenticação.');
  }

  async function toggleFavorite(id) {
    if (isDemo) {
      const saved = demo.favorites.includes(id);
      const next = { ...demo, favorites: saved ? demo.favorites.filter(favorite => favorite !== id) : [...demo.favorites, id] };
      if (saveDemo(next)) setNotice(saved ? 'Exemplo retirado dos seus salvos neste aparelho.' : 'Exemplo salvo neste aparelho. Veja em Meu perfil.');
      return;
    }
    if (!session) { setNotice('Entre na sua conta para salvar publicações.'); return; }
    const saved = favorites.includes(id);
    const result = saved
      ? await supabase.from('favorites').delete().eq('user_id', session.user.id).eq('publication_id', id)
      : await supabase.from('favorites').insert({ user_id: session.user.id, publication_id: id });
    if (result.error) setError('Não foi possível atualizar seus favoritos.');
    else setFavorites(saved ? favorites.filter(favorite => favorite !== id) : [...favorites, id]);
  }

  function toggleInterest(entry) {
    const interested = demo.interested.includes(entry.id);
    const next = {
      ...demo,
      interested: interested ? demo.interested.filter(id => id !== entry.id) : [...demo.interested, entry.id],
      activity: interested ? demo.activity : [`Você demonstrou interesse no exemplo “${entry.title}”. Ninguém foi avisado.`, ...demo.activity]
    };
    if (saveDemo(next)) setNotice(interested ? 'Interesse retirado neste aparelho.' : 'Interesse marcado só neste aparelho. Ninguém foi avisado.');
  }

  function removeDemoPublication(entry) {
    const next = {
      ...demo,
      publications: demo.publications.filter(publication => publication.id !== entry.id),
      favorites: demo.favorites.filter(id => id !== entry.id)
    };
    if (saveDemo(next)) {
      setNotice('Exemplo apagado deste aparelho.');
      navigate('/explorar');
    }
  }

  async function share(entry) {
    if (isDemo && entry.localOnly) { setNotice('Este exemplo só existe neste aparelho e não pode ser compartilhado.'); return; }
    const url = createPublicationUrl(window.location.origin, entry.id);
    try {
      if (navigator.share) await navigator.share({ title: entry.title, text: `Confira no Conecta Ponto: ${entry.title}`, url });
      else { await navigator.clipboard.writeText(url); setNotice('Link copiado para compartilhar.'); }
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setError('Não foi possível compartilhar o link.');
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (onPublish && form.category === 'servicos' && form.type === 'oferta') {
      navigate('/oferecer-servico');
      setNotice('Termine de preencher seu serviço aqui.');
      return;
    }
    const submission = onServicePublish ? { ...form, category: 'servicos', type: 'oferta' } : form;
    const errors = validateListing(submission);
    const contact = onServicePublish && showWhatsApp ? normalizeWhatsApp(whatsApp) : null;
    if (onServicePublish && showWhatsApp && !contact) errors.whatsapp = 'Digite o número com DDD. Exemplo: (38) 99999-1234.';
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    if (isDemo) {
      const example = { ...submission, title: submission.title.trim(), description: submission.description.trim(), location: submission.location.trim(), id: `exemplo-${crypto.randomUUID()}`, localOnly: true };
      const next = { ...demo, publications: [example, ...demo.publications], activity: ['Seu exemplo foi criado neste aparelho. Ninguém mais pode vê-lo.', ...demo.activity] };
      if (!saveDemo(next)) return;
      setForm({ title: '', description: '', category: '', type: 'oferta', location: '' });
      setShowWhatsApp(false); setWhatsApp('');
      setNotice('Exemplo criado só neste aparelho. Ele não foi enviado para ninguém.');
      navigate(`/publicacao/${example.id}`);
      return;
    }
    if (!session || !supabase) { setNotice('Entre na sua conta para publicar. Seu rascunho ficará salvo neste aparelho.'); return; }
    setSaving(true);
    const payload = {
      title: submission.title.trim(), description: submission.description.trim(), category: submission.category,
      type: submission.type, location: submission.location.trim(), author_id: session.user.id,
      ...(onServicePublish && contact ? { contact_whatsapp: contact } : {})
    };
    const request = supabase.from('publications').insert(payload);
    const { data: created, error: saveError } = onServicePublish
      ? await request.select('id,title,description,category,type,location,created_at,author_id,contact_whatsapp').single()
      : await request;
    setSaving(false);
    if (saveError) {
      setError(onServicePublish && saveError.code === 'P0001'
        ? 'Não foi possível registrar o endereço de rede com segurança. Seu serviço não foi publicado. Tente novamente ou procure o administrador.'
        : 'Não foi possível enviar sua publicação. Tente novamente.');
      return;
    }
    setForm({ title: '', description: '', category: '', type: 'oferta', location: '' });
    setShowWhatsApp(false); setWhatsApp('');
    const draftClear = removeLocalValue('publication-draft');
    if (draftClear.error) setError('Sua publicação foi enviada, mas não foi possível apagar o rascunho salvo neste aparelho.');
    if (onServicePublish) {
      setListings(previous => [fromDatabase(created), ...previous.filter(entry => entry.id !== created.id)]);
      setNotice('Seu serviço foi publicado! Ele pode receber avaliações com o tempo.');
      navigate(`/publicacao/${created.id}`);
    } else {
      setNotice('Publicação enviada para análise. Obrigado por contribuir!');
      navigate('/');
    }
  }

  return <div className="app">
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={() => navigate('/')} aria-label="Conecta Ponto, início">
          <img src="/icon.svg" alt="" />
          <span><strong>Conecta</strong><b>Ponto</b></span>
        </button>
        <div className="brand-tagline">Nossa cidade.<br /><strong>Nossa comunidade.</strong></div>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <button className={onHome ? 'active' : ''} onClick={() => navigate('/')}><House /> Início</button>
          <button className={onExplore ? 'active' : ''} onClick={() => explore()}><Compass /> Explorar</button>
          <button className={onPublish || onServicePublish ? 'active' : ''} onClick={() => navigate('/publicar')}><CirclePlus /> Publicar</button>
          <button onClick={() => explore('eventos')}><CalendarDays /> Eventos</button>
        </nav>
        <div className="header-actions">
          <button className="icon-button notification-button" onClick={() => navigate('/notificacoes')} aria-label="Notificações"><Bell /></button>
          <button className="profile-button" onClick={() => navigate('/perfil')}><span className="avatar">CP</span><span>Meu perfil</span><ChevronDown size={16} /></button>
        </div>
      </div>
    </header>

    {!online && <div className="status-bar">Você está offline. Algumas informações podem não estar disponíveis.</div>}
    {isDemo && <div className="demo-bar"><span>✦</span> Demonstração: anúncios são fictícios. Contatos e publicações são só testes neste aparelho.</div>}
    {notice && <div className="feedback" role="status">{notice}{updateWorker && <button className="update-action" onClick={() => { updateRequested.current = true; updateWorker.postMessage({ type: 'SKIP_WAITING' }); }}>Atualizar agora</button>}<button onClick={() => { setNotice(''); setUpdateWorker(null); }} aria-label="Fechar"><X size={18} /></button></div>}
    {error && <div className="feedback error" role="alert">{error}<button onClick={() => setError('')} aria-label="Fechar"><X size={18} /></button></div>}

    <main className="container">
      {(onHome || onExplore) && <>
        <section className="hero">
          <div className="hero-content">
            <div className="location-pill"><MapPin size={15} fill="currentColor" /> Ponto Chique <span>·</span> Minas Gerais</div>
            <p className="eyebrow hero-eyebrow">JUNTOS, MAIS PERTO DE TUDO</p>
            <h1>O melhor da nossa<br /><em>comunidade</em>, pertinho de você.</h1>
            <p>Encontre pessoas, produtos e serviços da nossa cidade.</p>
            <form className="search-box" onSubmit={event => { event.preventDefault(); explore(category, query); }}>
              <Search size={20} aria-hidden="true" />
              <input aria-label="Buscar no Conecta Ponto" value={query} onChange={event => setQuery(event.target.value)} placeholder="O que você está procurando?" />
              <button type="submit">Buscar <ArrowRight size={17} /></button>
            </form>
          </div>
          <div className="hero-caption"><MapPin size={13} /> Nossa cidade, nosso lugar.</div>
        </section>

        <section className="quick-actions" aria-label="Como podemos ajudar?">
          <button onClick={() => explore()} className="quick-action need"><span className="quick-icon"><Search /></span><span><strong>Estou precisando</strong><small>Encontre o que você procura por aqui</small></span><ArrowRight className="quick-arrow" /></button>
          <button onClick={() => navigate('/publicar')} className="quick-action offer"><span className="quick-icon"><Heart /></span><span><strong>Tenho para oferecer</strong><small>Compartilhe com a comunidade</small></span><ArrowRight className="quick-arrow" /></button>
        </section>
        <button className="service-entry" onClick={() => navigate('/oferecer-servico')}><span className="quick-icon"><Wrench /></span><span><strong>Trabalha por conta própria?</strong><small>Divulgue seu serviço de graça, mesmo sem avaliações.</small></span><span className="service-entry-action">Anunciar meu serviço <ArrowRight size={17} /></span></button>

        <section className="categories-section">
          <div className="section-heading compact"><div><p className="eyebrow">ENCONTRE O QUE PRECISA</p><h2>Explore por categoria</h2></div><button className="text-link" onClick={() => explore('', '', { preserveScroll: true })}>Ver tudo <ArrowRight size={16} /></button></div>
          <div className="category-grid">{categories.map(cat => {
            const Icon = icons[cat.icon];
            return <button key={cat.id} className={`category-item ${category === cat.id ? 'selected' : ''}`} onClick={() => explore(cat.id, '', { preserveScroll: true })}>
              <span className={`category-icon ${cat.color}`}><Icon size={22} strokeWidth={1.8} /></span><span>{cat.name}</span>
            </button>;
          })}</div>
        </section>

        <div className="content-grid">
          <div className="primary-content">
            {onHome ? <>
              <section className="listing-section">
                <div className="section-heading"><div><p className="eyebrow">{isDemo ? 'AVALIAÇÕES DE EXEMPLO' : 'ESCOLHIDOS PELA COMUNIDADE'}</p><h2>Comércios e serviços em destaque</h2><p>{isDemo ? 'Notas fictícias para mostrar como funciona.' : 'Destaques levam em conta as notas e a quantidade de avaliações.'}</p></div><button className="text-link" onClick={() => explore()}>Ver todos <ArrowRight size={16} /></button></div>
                {loading || ratingStatus === 'loading' ? <p className="empty">Carregando avaliações...</p> : ratingStatus === 'error' ? <p className="empty">Não foi possível carregar os destaques. Tente novamente mais tarde.</p> : featured.length ? <div className="cards-grid">{featured.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} ratingStatus={ratingStatus} />)}</div> : <p className="empty">Ainda não há avaliações para mostrar destaques. Explore as publicações da comunidade.</p>}
              </section>
              <section className="community-banner"><div className="banner-icon"><CalendarDays size={28} /></div><div><h3>{isDemo ? 'Como divulgar um evento?' : 'Acontecendo na nossa cidade'}</h3><p>{isDemo ? 'Veja exemplos de encontros e atividades.' : 'Encontros, feiras e momentos para estarmos juntos.'}</p></div><button onClick={() => explore('eventos')}>{isDemo ? 'Ver exemplos' : 'Ver agenda'} <ArrowRight size={16} /></button></section>
              <section className="listing-section recent-section"><div className="section-heading"><div><p className="eyebrow">DA NOSSA COMUNIDADE</p><h2>{isDemo ? 'Mais exemplos para conhecer' : 'Publicações recentes'}</h2><p>{isDemo ? 'Veja como as pessoas poderão usar o aplicativo.' : 'Tem sempre algo novo acontecendo por aqui.'}</p></div><button className="text-link" onClick={() => explore()}>Ver todas <ArrowRight size={16} /></button></div><div className="cards-grid">{visibleListings.filter(entry => !featured.some(top => top.id === entry.id)).slice(0, 4).map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} ratingStatus={ratingStatus} />)}</div></section>
            </> : <section className="listing-section">
              <div className="section-heading"><div><p className="eyebrow">DESCUBRA O QUE ESTÁ POR PERTO</p><h2>{categoryById(category)?.name || 'Explore a comunidade'}</h2><p>{loading || (category === 'servicos' && serviceLoading && !serviceListings.length) ? 'Carregando...' : `${filtered.length} ${filtered.length === 1 ? 'resultado encontrado' : 'resultados encontrados'}${!isDemo && category === 'servicos' && serviceHasMore ? ' entre os serviços carregados' : ''}`}</p></div>{category && <button className="text-link" onClick={() => setCategory('')}>Limpar filtro <X size={15} /></button>}</div>
              {category === 'servicos' && <p className="service-discovery-note">Todos os serviços podem aparecer aqui, mesmo sem avaliações. <button onClick={() => navigate('/oferecer-servico')}>Anunciar meu serviço <ArrowRight size={16} /></button></p>}
              {filtered.length ? <div className="cards-grid">{filtered.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} ratingStatus={ratingStatus} />)}</div> : !loading && (category !== 'servicos' || (!serviceLoading && !serviceFailed)) && <div className="empty"><Search /><h3>Nada encontrado por enquanto</h3><p>Tente outra busca ou escolha uma categoria diferente.</p><button className="outline-button" onClick={() => { setCategory(''); setQuery(''); }}>Limpar busca</button></div>}
              {!isDemo && category === 'servicos' && serviceFailed && <p className="service-error">Não foi possível carregar os serviços. <button className="outline-button" disabled={serviceLoading} onClick={() => loadServices(serviceListings.length)}>Tentar novamente</button></p>}
              {!isDemo && category === 'servicos' && serviceHasMore && <button className="outline-button load-more-services" disabled={serviceLoading} onClick={() => loadServices(serviceListings.length)}>{serviceLoading ? 'Carregando...' : 'Ver mais serviços'} <ArrowRight size={17} /></button>}
            </section>}
          </div>
          <aside className="sidebar">
            <div className="side-card"><div className="side-heading"><span className="side-icon orange"><Megaphone size={19} /></span><div><h3>Avisos da comunidade</h3><p>{isDemo ? 'Exemplos fictícios' : 'Fique por dentro'}</p></div></div>
              {listings.filter(entry => entry.category === 'avisos').slice(0, 3).map(entry => <button className="side-item" key={entry.id} onClick={() => navigate(`/publicacao/${entry.id}`)}><span className="side-dot orange">✦</span><span><strong>{entry.title}</strong><small>{entry.subtitle || 'Aviso da comunidade'}</small></span><ChevronRight size={17} /></button>)}
              {!listings.some(entry => entry.category === 'avisos') && <p className="side-empty">Nenhum aviso disponível no momento.</p>}
              <button className="side-link" onClick={() => explore('avisos')}>Ver todos os avisos <ArrowRight size={15} /></button>
            </div>
            <div className="side-card"><div className="side-heading"><span className="side-icon green"><CalendarDays size={19} /></span><div><h3>{isDemo ? 'Exemplos de eventos' : 'Próximos eventos'}</h3><p>{isDemo ? 'Não são eventos reais' : 'Para marcar na agenda'}</p></div></div>
              {listings.filter(entry => entry.category === 'eventos').slice(0, 3).map(entry => <button className="side-item" key={entry.id} onClick={() => navigate(`/publicacao/${entry.id}`)}>{entry.image ? <img src={entry.image} alt="" /> : <span className="side-dot green"><CalendarDays size={17} /></span>}<span><strong>{entry.title}</strong><small><MapPin size={12} /> {entry.location || 'Ponto Chique'}</small></span><ChevronRight size={17} /></button>)}
              {!listings.some(entry => entry.category === 'eventos') && <p className="side-empty">Nenhum evento disponível no momento.</p>}
              <button className="side-link" onClick={() => explore('eventos')}>Ver agenda completa <ArrowRight size={15} /></button>
            </div>
            <button className="side-help city-link" onClick={() => navigate('/nossa-cidade')}><MapPin size={24} /><span><strong>Conheça nossa cidade</strong><small>Um pouco da história de Ponto Chique <ArrowRight size={15} /></small></span></button>
          </aside>
        </div>
      </>}

      {onServicePublish && <section className="page-panel service-form-panel"><button className="back-link" onClick={() => explore('servicos')}><ArrowLeft size={18} /> Voltar para serviços</button><p className="eyebrow">É GRÁTIS E SIMPLES</p><h1>{isDemo ? 'Teste: anuncie um serviço' : 'Anuncie seu serviço'}</h1><p>{isDemo ? 'Faça um teste. Ele aparece só neste aparelho, sem enviar dados para ninguém.' : 'Conte o que você faz. Seu serviço aparece na hora, mesmo sem nenhuma avaliação.'}</p>
        <form className="publication-form" onSubmit={submit}>
          <label>Qual serviço você faz?<input value={form.title} maxLength={100} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Faço consertos elétricos" />{formErrors.title && <small className="field-error">{formErrors.title}</small>}</label>
          <label>Conte um pouco mais<textarea value={form.description} maxLength={2000} onChange={e => setForm({ ...form, description: e.target.value })} rows="4" placeholder="Ex.: Faço instalações e pequenos consertos em casas." />{formErrors.description && <small className="field-error">{formErrors.description}</small>}</label>
          <label>Onde você atende? <span className="optional">(opcional)</span><input value={form.location} maxLength={100} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Ex.: Centro ou zona rural" /></label>
          <div className="contact-option"><label><input type="checkbox" checked={showWhatsApp} onChange={e => setShowWhatsApp(e.target.checked)} /> Quero mostrar meu número de WhatsApp no anúncio</label><p>Seu número ficará público para qualquer pessoa entrar em contato. É opcional.</p>{showWhatsApp && <label>WhatsApp com DDD<input type="tel" autoComplete="tel" value={whatsApp} maxLength={24} onChange={e => setWhatsApp(e.target.value)} placeholder="(38) 99999-1234" />{formErrors.whatsapp && <small className="field-error">{formErrors.whatsapp}</small>}</label>}</div>
          <p className="form-hint"><ShieldCheck size={18} /> {isDemo ? 'Isto é um teste: não use dados pessoais. O anúncio não será enviado.' : 'Por segurança, guardamos sua conta, a data e o endereço de rede informado pelo acesso por 30 dias e apagamos em seguida. O endereço de rede não é público.'}</p>
          {!isDemo && !session && <div className="service-sign-in"><p>Para publicar, primeiro entre com sua conta Google. O texto fica salvo neste aparelho.</p><button type="button" className="outline-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button><small>Por privacidade, o número de WhatsApp não fica salvo no rascunho. Digite-o depois de entrar.</small></div>}
          <button className="primary-button" disabled={saving}>{saving ? 'Publicando...' : isDemo ? 'Criar exemplo neste aparelho' : 'Publicar meu serviço'} <ArrowRight size={17} /></button>
        </form></section>}

      {onPublish && <section className="page-panel"><p className="eyebrow">COMPARTILHE COM A COMUNIDADE</p><h1>{isDemo ? 'Criar um exemplo' : 'Criar publicação'}</h1><p>{isDemo ? 'Faça um teste. Seu exemplo ficará somente neste aparelho e não será enviado a ninguém.' : 'Conte para seus vizinhos o que você precisa ou tem para oferecer. Outros tipos de publicação serão analisados antes de aparecer.'}</p><button className="outline-button service-publish-link" onClick={() => navigate('/oferecer-servico')}><Wrench size={18} /> Quero anunciar meu serviço</button>
        <form className="publication-form" onSubmit={submit}>
          <label>O que você quer fazer?<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="oferta">Oferecer</option><option value="pedido">Pedir</option><option value="anuncio">Anunciar</option></select></label>
          <label>Categoria<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Selecione uma categoria</option>{categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</select>{formErrors.category && <small className="field-error">{formErrors.category}</small>}</label>
          <label>Título<input value={form.title} maxLength={100} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Preciso de ajuda com minha horta" />{formErrors.title && <small className="field-error">{formErrors.title}</small>}</label>
          <label>Descrição<textarea value={form.description} maxLength={2000} onChange={e => setForm({ ...form, description: e.target.value })} rows="5" placeholder="Compartilhe os detalhes importantes." />{formErrors.description && <small className="field-error">{formErrors.description}</small>}</label>
          <label>Bairro ou comunidade <span className="optional">(opcional)</span><input value={form.location} maxLength={100} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Ex.: Centro ou zona rural" /></label>
          <p className="form-hint"><ShieldCheck size={18} /> Não inclua dados sensíveis ou endereço residencial exato. Seu rascunho fica salvo neste aparelho.</p>
          <button className="primary-button" disabled={saving}>{saving ? 'Enviando...' : form.category === 'servicos' && form.type === 'oferta' ? 'Continuar para meu serviço' : isDemo ? 'Criar exemplo neste aparelho' : 'Enviar para análise'} <ArrowRight size={17} /></button>
        </form></section>}

      {onProfile && <section className="page-panel narrow"><p className="eyebrow">SEU ESPAÇO</p><h1>Meu perfil</h1>{isDemo ? <><p>Você está testando o aplicativo. Seus exemplos e itens salvos ficam somente neste aparelho.</p><button className="primary-button" onClick={() => navigate('/favoritos')}><Heart size={18} /> Ver meus salvos</button><button className="outline-button" onClick={() => navigate('/publicar')}><CirclePlus size={18} /> Criar um exemplo</button></> : session ? <><p>Você está conectado como {session.user.user_metadata?.full_name || 'morador(a)'}.</p><button className="outline-button" onClick={() => navigate('/favoritos')}><Heart size={17} /> Ver favoritos</button><button className="outline-button" onClick={async () => { const { error: signOutError } = await supabase.auth.signOut(); if (signOutError) setError('Não foi possível sair da conta.'); }}>Sair da conta</button></> : <><p>Entre para publicar e salvar o que é importante para você.</p><button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></>}</section>}
      {onFavorites && <section className="page-panel"><p className="eyebrow">SEU ESPAÇO</p><h1>Meus salvos</h1>{isDemo && <p>Estes exemplos estão salvos apenas neste aparelho.</p>}{!isDemo && !session ? <p>Entre na sua conta para ver seus salvos.</p> : savedFavorites.length ? <div className="cards-grid">{visibleListings.filter(entry => savedFavorites.includes(entry.id)).map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} ratingStatus={ratingStatus} />)}</div> : <p>Você ainda não salvou nada. Toque no coração para guardar algo aqui.</p>}<button className="outline-button" onClick={() => explore()}>Procurar coisas <ArrowRight size={17} /></button></section>}
      {onNotifications && <section className="page-panel narrow"><p className="eyebrow">FIQUE POR DENTRO</p><h1>Notificações</h1>{isDemo ? <><p>Aqui aparecem os testes feitos neste aparelho. Nenhuma mensagem foi enviada a outra pessoa.</p>{demo.activity.length ? <><ul className="activity-list">{demo.activity.map((message, index) => <li key={`${index}-${message}`}><Bell size={18} /> {message}</li>)}</ul><button className="outline-button" onClick={() => { if (saveDemo({ ...demo, activity: [] })) setNotice('Avisos de teste apagados deste aparelho.'); }}>Limpar avisos de teste</button></> : <p>Nenhum aviso de teste por enquanto. Experimente criar um exemplo ou marcar interesse em um evento.</p>}</> : <><p>As notificações ainda não estão disponíveis nesta versão. Consulte os avisos da comunidade para novidades.</p><button className="outline-button" onClick={() => explore('avisos')}>Ver avisos <ArrowRight size={17} /></button></>}</section>}
      {onCity && <section className="page-panel city-page"><button className="back-link" onClick={() => navigate('/')}><ArrowLeft size={18} /> Voltar ao início</button><p className="eyebrow">NOSSA CIDADE</p><h1>Conheça Ponto Chique</h1><p>Ponto Chique fica no norte de Minas Gerais, na região do São Francisco. É uma cidade com uma história ligada ao rio e à vida na roça.</p><div className="city-facts"><div><strong>3.747 pessoas</strong><span>no Censo de 2022</span></div><div><strong>Minas Gerais</strong><span>estado onde fica a cidade</span></div></div><h2>Um pouco da nossa história</h2><p>Segundo a Prefeitura, moradores de uma antiga comunidade às margens do Rio São Francisco formaram o povoado de Ponto Chique depois de enchentes. O município foi emancipado em 1995.</p><p>A história contada pela Prefeitura também fala de plantações como feijão, milho e mandioca. Os anúncios deste aplicativo são apenas exemplos e não representam produtores reais.</p><h2>Saiba mais nas fontes oficiais</h2><div className="source-links"><a href="https://www.pontochique.mg.gov.br/institucional/historia" target="_blank" rel="noreferrer">História da cidade — Prefeitura <ArrowRight size={17} /></a><a href="https://www.ibge.gov.br/cidades-e-estados/mg/ponto-chique.html" target="_blank" rel="noreferrer">Dados da cidade — IBGE <ArrowRight size={17} /></a><a href="https://www.pontochique.mg.gov.br/" target="_blank" rel="noreferrer">Site da Prefeitura <ArrowRight size={17} /></a></div><p className="source-date">Fontes consultadas em novembro de 2026. Para serviços e avisos atuais, consulte diretamente a Prefeitura.</p></section>}
      {route.startsWith('/publicacao/') && <section className="page-panel detail-panel"><button className="back-link" onClick={() => navigate('/explorar')}><ArrowLeft size={17} /> Voltar para explorar</button>{loading || detailLoading ? <p>Carregando...</p> : item ? <>{isDemo && <p className="example-label">EXEMPLO DE DEMONSTRAÇÃO · NÃO É UM ANÚNCIO REAL</p>}<p className="eyebrow">{categoryById(item.category)?.name}</p><h1>{item.title}</h1>{item.image && <img className="detail-image" src={item.image} alt="" />}<p className="detail-location"><MapPin size={17} /> {item.location || 'Ponto Chique'}</p><p className="detail-description">{item.description}</p>{isDemo && <div className="example-explanation"><strong>Este é apenas um exemplo.</strong><p>{item.localOnly ? 'Você criou este teste. Ele não foi enviado a ninguém.' : 'Não há uma pessoa ou evento real por trás deste anúncio. Você pode testar os botões com segurança.'}</p></div>}<div className="detail-actions">{isDemo && !item.localOnly && item.category !== 'avisos' && (item.category === 'eventos' ? <button className="primary-button" onClick={() => toggleInterest(item)}><CalendarDays size={18} /> {demo.interested.includes(item.id) ? 'Retirar interesse' : 'Tenho interesse'}</button> : <button className="primary-button" onClick={() => setNotice('Isto é só um teste. Nenhuma mensagem foi enviada e não existe contato real para este exemplo.')}><MessageCircle size={18} /> Testar contato</button>)}<button className="outline-button" onClick={() => toggleFavorite(item.id)}><Heart size={18} fill={savedFavorites.includes(item.id) ? 'currentColor' : 'none'} /> {savedFavorites.includes(item.id) ? 'Salvo' : 'Salvar'}</button>{!item.localOnly && <button className="outline-button" onClick={() => share(item)}><Share2 size={18} /> Compartilhar</button>}{item.localOnly && <button className="outline-button" onClick={() => removeDemoPublication(item)}>Apagar meu exemplo</button>}</div>{isRateable(item) && <RatingPanel entry={item} summary={ratingSummaries[item.id]} selected={selectedRating} setSelected={setSelectedRating} ownRating={ownRating} loading={ratingLoading} saving={ratingSaving} session={session} signIn={signIn} submitRating={submitRating} removeRating={removeRating} />}{item.localOnly && <p className="form-hint">Este exemplo está apenas neste aparelho. Outras pessoas não podem vê-lo.</p>}</> : <><h1>Publicação não encontrada</h1><p>Ela pode ter sido removida ou não estar mais disponível.</p></>}</section>}
      {!knownRoute && <section className="page-panel"><h1>Página não encontrada</h1><button className="outline-button" onClick={() => navigate('/')}>Voltar ao início</button></section>}

      {showInstall && (installPrompt || /iPhone|iPad|iPod/.test(navigator.userAgent)) && <div className="install-note"><div><strong>Leve o Conecta Ponto com você</strong><p>{installPrompt ? 'Instale o aplicativo para acessar mais rápido.' : 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.'}</p></div>{installPrompt && <button onClick={async () => { await installPrompt.prompt(); setInstallPrompt(null); }}>Instalar</button>}<button aria-label="Dispensar instruções de instalação" onClick={() => { const result = writeLocalValue('install-dismissed', '1'); if (result.error) setError('Não foi possível salvar esta preferência neste aparelho.'); setShowInstall(false); }}><X size={18} /></button></div>}
    </main>
    <footer><span>Conecta Ponto</span> · Nossa cidade. Nossa comunidade. <span>Feito para conectar pessoas. ♡</span></footer>
    <nav className="mobile-nav" aria-label="Navegação principal">
      <button className={onHome ? 'active' : ''} onClick={() => navigate('/')}><House /><span>Início</span></button>
      <button className={onExplore ? 'active' : ''} onClick={() => explore()}><Compass /><span>Explorar</span></button>
      <button className={`mobile-publish ${onPublish || onServicePublish ? 'active' : ''}`} onClick={() => navigate('/publicar')}><span><CirclePlus /></span><small>Publicar</small></button>
      <button className={onNotifications ? 'active' : ''} onClick={() => navigate('/notificacoes')}><Bell /><span>Notificações</span></button>
      <button className={onProfile ? 'active' : ''} onClick={() => navigate('/perfil')}><span className="mobile-avatar">CP</span><span>Meu perfil</span></button>
    </nav>
  </div>;
}

function RatingSummary({ summary }) {
  if (!summary || summary.status) return <span className="rating-summary">{summary?.status === 'loading' ? 'Carregando avaliações...' : 'Avaliações indisponíveis'}</span>;
  if (!summary?.count) return <span className="rating-summary">Ainda sem avaliações</span>;
  const average = (summary.total / summary.count).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <span className="rating-summary"><Star size={16} fill="currentColor" aria-hidden="true" /><strong>{average}</strong> <span>({summary.count} {summary.count === 1 ? 'avaliação' : 'avaliações'})</span></span>;
}

function RatingPanel({ entry, summary, selected, setSelected, ownRating, loading, saving, session, signIn, submitRating, removeRating }) {
  const contactUrl = createWhatsAppUrl(entry.contact_whatsapp, `Olá! Vi seu serviço no Conecta Ponto: ${entry.title}. Gostaria de saber mais.`);
  return <>{!isDemo && entry.category === 'servicos' && <div className="service-contact">{contactUrl ? <a className="primary-button" href={contactUrl} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar no WhatsApp</a> : <p>A pessoa que anunciou não informou um WhatsApp válido.</p>}</div>}<section className="rating-panel" aria-labelledby="rating-title">
    <h2 id="rating-title">Avaliações</h2>
    <RatingSummary summary={summary} />
    {isDemo && <p>As notas são fictícias. Sua avaliação de teste fica só neste aparelho.</p>}
    {isDemo && entry.localOnly || !isDemo && session && entry.author_id === session.user.id
      ? <p>Você não pode avaliar seu próprio anúncio.</p>
      : !isDemo && !session
        ? <><p>Usou este serviço ou comprou neste comércio? Entre para dar sua nota.</p><button className="outline-button" onClick={signIn}>Entrar para avaliar</button></>
        : <form onSubmit={submitRating}><fieldset disabled={loading || saving}><legend>{ownRating ? 'Sua nota. Para mudar, escolha outra:' : 'Qual é a sua nota?'}</legend><div className="rating-choices">{[1, 2, 3, 4, 5].map(star => <label key={star} className={selected === star ? 'chosen' : ''}><input type="radio" name="stars" value={star} checked={selected === star} onChange={() => setSelected(star)} /><Star size={22} fill={star <= selected ? 'currentColor' : 'none'} aria-hidden="true" /><span>{star}</span><span className="sr-only">{star === 1 ? ' estrela' : ' estrelas'}</span></label>)}</div></fieldset><button className="primary-button" disabled={loading || saving || !selected}>{saving ? 'Salvando...' : ownRating ? 'Atualizar minha nota' : 'Salvar minha nota'}</button>{Boolean(ownRating) && <button type="button" className="outline-button" disabled={saving} onClick={removeRating}>Retirar minha nota</button>}</form>}
    <p className="rating-help">Os destaques levam em conta a nota e quantas pessoas avaliaram. Uma nota sozinha tem menos peso.</p>
  </section></>;
}

function ListingCard({ entry, navigate, favorites, toggleFavorite, summaries }) {
  const category = categoryById(entry.category);
  const Icon = icons[category?.icon] || Store;
  return <article className="listing-card">
    <button className="card-main" onClick={() => navigate(`/publicacao/${entry.id}`)} aria-label={`Ver ${entry.title}`}>
      <div className="card-image">{entry.image ? <img src={entry.image} alt="" loading="lazy" /> : <span className={`image-placeholder ${category?.color}`}><Icon size={36} /></span>}<span className="card-category">{category?.name}</span></div>
      {isDemo && <span className="card-demo-label">Exemplo fictício</span>}
      <div className="card-body"><h3>{entry.title}</h3><p>{entry.subtitle || category?.name}</p>{isRateable(entry) && <RatingSummary summary={summaries[entry.id]} />}<span className="card-location"><MapPin size={14} /> {entry.location || 'Ponto Chique'}</span></div>
    </button>
    <button className="favorite-button" onClick={() => toggleFavorite(entry.id)} aria-label={`${favorites.includes(entry.id) ? 'Remover dos' : 'Adicionar aos'} favoritos`}><Heart size={18} fill={favorites.includes(entry.id) ? 'currentColor' : 'none'} /></button>
  </article>;
}

createRoot(document.getElementById('root')).render(<App />);
