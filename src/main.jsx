import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, Bell, BriefcaseBusiness, CalendarDays, CarFront,
  ChevronDown, ChevronRight, CirclePlus, Compass, Heart, House, MapPin, Megaphone,
  MessageCircle, Search, Share2, ShieldCheck, Sprout, Star, Store, Tag, UsersRound, Wrench, X
} from 'lucide-react';
import { categories, DEFAULT_MUNICIPALITY_ID, demoListings, expandSearchTerms, filterListings, formatCpfInput, normalize, normalizeCpf, normalizeWhatsApp, validateListing } from './data';
import { demoSummary, isRateable, rankedListings } from './ratings';
import { createDiscoveryUrl, createPublicationUrl, createWhatsAppShareUrl, createWhatsAppUrl } from './sharing';
import { readCommunityRequestDraft, readLocalValue, readPublicationDraft, removeLocalValue, writeLocalValue } from './storage';
import { configurationError, supabase } from './supabase';
import './styles.css';

const icons = { Store, Wrench, Sprout, CarFront, BriefcaseBusiness, Tag, CalendarDays, UsersRound, Megaphone, Heart, MapPin };
const categoryById = id => categories.find(category => category.id === id);
const publicationColumns = 'id,municipality_id,title,description,category,type,location,created_at,expires_at,author_id,status,contact_whatsapp,request_status,request_urgency,request_budget,request_preferred_contact,request_preferred_at';
const fromDatabase = row => ({ ...row, subtitle: row.subtitle || categoryById(row.category)?.name, image: null });
const getRoute = () => window.location.pathname;
const getSearch = () => window.location.search;
const isDemo = !supabase && !configurationError;
const emptyDemo = { favorites: [], publications: [], interested: [], activity: [], ratings: {}, responses: [] };
const emptyHomeContent = { requests: [], commerce: [], services: [], promotions: [], opportunities: [], events: [], notices: [], recent: [] };
const homeCategoryIds = ['comercio', 'servicos', 'produtos', 'produtores', 'promocoes', 'empregos', 'classificados', 'eventos'];
const emptyRequestForm = {
  title: '', description: '', category: '', location: '', urgency: 'normal',
  budget: '', preferredAt: '', expirationDays: '30', preferredContact: 'responses',
  whatsapp: '', shareWhatsApp: false
};

function loadDemo() {
  const stored = readLocalValue('conecta-demo');
  if (stored.error) return { data: emptyDemo, error: true };
  if (!stored.value) return { data: emptyDemo, error: false };
  try {
    const data = JSON.parse(stored.value);
    if (!data || !['favorites', 'publications', 'interested', 'activity'].every(key => Array.isArray(data[key]))) throw new Error('Invalid demo data');
    if (data.ratings !== undefined && (!data.ratings || Array.isArray(data.ratings) || typeof data.ratings !== 'object' || Object.values(data.ratings).some(value => !Number.isInteger(value) || value < 1 || value > 5))) throw new Error('Invalid demo ratings');
    if (data.responses !== undefined && !Array.isArray(data.responses)) throw new Error('Invalid demo responses');
    return { data: { ...data, ratings: data.ratings || {}, responses: data.responses || [] }, error: false };
  } catch {
    return { data: emptyDemo, error: true };
  }
}

function requestDraftFromEntry(entry) {
  const parsedPreferredAt = entry.request_preferred_at ? new Date(entry.request_preferred_at) : null;
  const preferredAt = parsedPreferredAt && !Number.isNaN(parsedPreferredAt.getTime())
    ? new Date(parsedPreferredAt.getTime() - parsedPreferredAt.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : '';
  return {
    ...emptyRequestForm,
    title: entry.title,
    description: entry.description,
    category: entry.category,
    location: entry.location || '',
    urgency: entry.request_urgency || 'normal',
    budget: entry.request_budget == null ? '' : String(entry.request_budget),
    preferredAt,
    expirationDays: '30',
    preferredContact: entry.request_preferred_contact || 'responses',
    whatsapp: entry.contact_whatsapp || '',
    shareWhatsApp: Boolean(entry.contact_whatsapp)
  };
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [routeSearch, setRouteSearch] = useState(getSearch);
  const onHome = route === '/';
  const onExplore = route === '/explorar';
  const onRequests = route === '/pedidos';
  const onPublish = route === '/publicar';
  const onRequestPublish = route === '/publicar/pedido';
  const onGeneralPublish = route === '/publicar/publicacao';
  const onServicePublish = route === '/oferecer-servico';
  const onCommunity = route === '/comunidade';
  const onProfile = route === '/perfil';
  const onAnswers = route === '/respostas';
  const onProfileSettings = route === '/perfil/configuracoes';
  const onNotifications = route === '/notificacoes';
  const onFavorites = route === '/favoritos';
  const onCity = route === '/nossa-cidade';
  const knownRoute = onHome || onExplore || onRequests || onPublish || onRequestPublish || onGeneralPublish || onServicePublish || onCommunity || onProfile || onAnswers || onProfileSettings || onNotifications || onFavorites || onCity || route.startsWith('/publicacao/');
  const [initialDemo] = useState(() => isDemo ? loadDemo() : { data: emptyDemo, error: false });
  const [initialDraft] = useState(readPublicationDraft);
  const [initialRequestDraft] = useState(readCommunityRequestDraft);
  const [initialInstallDismissed] = useState(() => readLocalValue('install-dismissed'));
  const [demo, setDemo] = useState(initialDemo.data);
  const [listings, setListings] = useState(supabase || configurationError ? [] : demoListings);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [homeContent, setHomeContent] = useState(emptyHomeContent);
  const [homeLoading, setHomeLoading] = useState(Boolean(supabase));
  const [homeFailed, setHomeFailed] = useState(false);
  const homeLoaded = useRef(false);
  const [error, setError] = useState(configurationError
    ? 'Configuração incompleta: informe a URL e a chave pública do Supabase.'
    : initialDemo.error
      ? 'Não foi possível ler os dados da demonstração salvos neste aparelho.'
      : initialDraft.error
        ? 'Não foi possível ler o rascunho salvo neste aparelho.'
        : initialRequestDraft.error
          ? 'Não foi possível ler o rascunho do pedido salvo neste aparelho.'
          : initialInstallDismissed.error
            ? 'Não foi possível ler as preferências salvas neste aparelho.'
            : '');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState(() => new URLSearchParams(getSearch()).get('q') || '');
  const [category, setCategory] = useState(() => new URLSearchParams(getSearch()).get('categoria') || '');
  const [locationFilter, setLocationFilter] = useState(() => new URLSearchParams(getSearch()).get('local') || '');
  const [urgencyFilter, setUrgencyFilter] = useState(() => new URLSearchParams(getSearch()).get('urgencia') || '');
  const [dateFilter, setDateFilter] = useState(() => new URLSearchParams(getSearch()).get('desde') || '');
  const [session, setSession] = useState(null);
  const [cpfStatus, setCpfStatus] = useState('unknown');
  const [cpfVersion, setCpfVersion] = useState(0);
  const [favorites, setFavorites] = useState([]);
  const [favoriteListings, setFavoriteListings] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesFailed, setFavoritesFailed] = useState(false);
  const [favoritesVersion, setFavoritesVersion] = useState(0);
  const [favoritesFetchedKey, setFavoritesFetchedKey] = useState(null);
  const [myPublications, setMyPublications] = useState([]);
  const [myPublicationsLoading, setMyPublicationsLoading] = useState(false);
  const [myResponses, setMyResponses] = useState([]);
  const [myResponsesLoading, setMyResponsesLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationVersion, setNotificationVersion] = useState(0);
  const [summaries, setSummaries] = useState({});
  const [topListings, setTopListings] = useState([]);
  const [discoveryListings, setDiscoveryListings] = useState([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryFailed, setDiscoveryFailed] = useState(false);
  const [discoveryOffset, setDiscoveryOffset] = useState(0);
  const [discoveryHasMore, setDiscoveryHasMore] = useState(false);
  const [discoveryVersion, setDiscoveryVersion] = useState(0);
  const discoveryRequest = useRef(0);
  const [communityFilter, setCommunityFilter] = useState('all');
  const [requestForm, setRequestForm] = useState(initialRequestDraft.value);
  const [requestFormErrors, setRequestFormErrors] = useState({});
  const [requestSaving, setRequestSaving] = useState(false);
  const [responseMessage, setResponseMessage] = useState('');
  const [responseWhatsApp, setResponseWhatsApp] = useState('');
  const [shareResponseWhatsApp, setShareResponseWhatsApp] = useState(false);
  const [responseSaving, setResponseSaving] = useState(false);
  const [requestResponses, setRequestResponses] = useState([]);
  const [responsesLoading, setResponsesLoading] = useState(false);
  const [responsesVersion, setResponsesVersion] = useState(0);
  const [responseCount, setResponseCount] = useState(0);
  const [hasResponded, setHasResponded] = useState(false);
  const [responseWithdrawSaving, setResponseWithdrawSaving] = useState(false);
  const [requestEditingId, setRequestEditingId] = useState(() => new URLSearchParams(getSearch()).get('editar') || '');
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
    setRouteSearch(getSearch());
    if (!preserveScroll) window.scrollTo(0, 0);
  }

  // Publishing, responding and rating need a registered CPF; the database enforces it too.
  const needsCpf = !isDemo && Boolean(session) && cpfStatus !== 'registered';

  function cpfMissing(requestError) {
    if (requestError?.code !== 'CPF01') return false;
    setCpfStatus('missing');
    setError('Confirme seu CPF para continuar.');
    return true;
  }

  function cpfRegistered() {
    setCpfStatus('registered');
    setNotice('CPF confirmado. Agora você pode publicar, responder a pedidos e avaliar.');
  }

  function cpfGate(purpose) {
    return <CpfGate status={cpfStatus} purpose={purpose} onRegistered={cpfRegistered} onRetry={() => setCpfVersion(version => version + 1)} />;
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
    const pop = () => {
      setRoute(getRoute());
      setRouteSearch(getSearch());
    };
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
    const params = new URLSearchParams(routeSearch);
    if (route === '/publicar/pedido') {
      setRequestEditingId(params.get('editar') || '');
      return;
    }
    if (route !== '/explorar' && route !== '/pedidos') return;
    setQuery(params.get('q') || '');
    setCategory(params.get('categoria') || '');
    setLocationFilter(params.get('local') || '');
    setUrgencyFilter(params.get('urgencia') || '');
    setDateFilter(params.get('desde') || '');
    setDiscoveryOffset(0);
  }, [route, routeSearch]);

  useEffect(() => {
    if (!onRequestPublish || !requestEditingId) return;
    if (isDemo) {
      const entry = demo.publications.find(publication => publication.id === requestEditingId);
      if (entry) setRequestForm(requestDraftFromEntry(entry));
      else setError('Este pedido de demonstração não está disponível neste aparelho.');
      return;
    }
    if (!supabase || !session) return;
    let active = true;
    supabase.from('publications')
      .select('id,municipality_id,title,description,category,type,location,contact_whatsapp,request_urgency,request_budget,request_preferred_contact,request_preferred_at')
      .eq('id', requestEditingId)
      .eq('author_id', session.user.id)
      .eq('municipality_id', DEFAULT_MUNICIPALITY_ID)
      .eq('type', 'pedido')
      .maybeSingle()
      .then(({ data, error: requestError }) => {
        if (!active) return;
        if (requestError || !data) setError('Não foi possível carregar seu pedido para edição.');
        else setRequestForm(requestDraftFromEntry(data));
      });
    return () => { active = false; };
  }, [onRequestPublish, requestEditingId, session?.user.id, demo.publications]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError) setError('Não foi possível verificar sua sessão.');
      else setSession(data.session);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    supabase.from('publications').select(publicationColumns).eq('municipality_id', DEFAULT_MUNICIPALITY_ID).eq('status', 'active').order('created_at', { ascending: false }).limit(100)
      .then(({ data, error: fetchError }) => {
        if (!active) return;
        if (fetchError) setError('Não foi possível carregar as publicações. Tente novamente mais tarde.');
        else setListings(data.map(fromDatabase));
        setLoading(false);
      });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    // Home always refreshes. Explore reuses the same notices and events in its sidebar,
    // so it loads them only when the visitor arrives without passing through Home.
    if (!supabase || !(onHome || onExplore && !homeLoaded.current)) {
      setHomeLoading(false);
      return;
    }
    let active = true;
    setHomeLoading(true);
    setHomeFailed(false);
    const search = (categoryId = null, type = null, limit = 3) => supabase.rpc('search_publications_v2', {
      p_search_terms: [],
      p_category: categoryId,
      p_type: type,
      p_municipality_id: DEFAULT_MUNICIPALITY_ID,
      p_location: null,
      p_urgency: null,
      p_created_after: null,
      p_offset: 0,
      p_limit: limit
    });
    const loadHomeContent = async () => {
      const results = await Promise.all([
        search(null, 'pedido', 4),
        search('comercio', 'oferta', 3),
        search('servicos', 'oferta', 3),
        search('promocoes', null, 3),
        search('empregos', null, 3),
        search('eventos', null, 3),
        search('avisos', null, 3),
        search(null, null, 4)
      ]);
      if (!active) return;
      const failed = results.some(result => result.error);
      if (failed) {
        setHomeFailed(true);
        setError('Não foi possível carregar o painel da comunidade. Tente novamente.');
      } else {
        const rows = results.map(result => (result.data || []).map(fromDatabase));
        homeLoaded.current = true;
        setHomeContent({
          requests: rows[0],
          commerce: rows[1],
          services: rows[2],
          promotions: rows[3],
          opportunities: rows[4],
          events: rows[5],
          notices: rows[6],
          recent: rows[7]
        });
      }
      setHomeLoading(false);
    };
    loadHomeContent();
    return () => { active = false; };
  }, [onHome, onExplore, discoveryVersion]);

  useEffect(() => {
    if (!supabase || (!onExplore && !onCommunity && !onRequests)) return;
    const request = ++discoveryRequest.current;
    const selectedCategory = onCommunity
      ? ['avisos', 'eventos', 'empregos', 'promocoes', 'classificados', 'servicos'].includes(communityFilter) ? communityFilter : null
      : category || null;
    const selectedType = onRequests || onCommunity && communityFilter === 'pedidos' ? 'pedido' : null;
    const dateValue = dateFilter ? new Date(`${dateFilter}T00:00:00.000Z`) : null;
    const createdAfter = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toISOString() : null;
    setDiscoveryLoading(true);
    setDiscoveryFailed(false);
    const timer = window.setTimeout(async () => {
      const { data, error: searchError } = await supabase.rpc('search_publications_v2', {
        p_search_terms: expandSearchTerms(query),
        p_category: selectedCategory,
        p_type: selectedType,
        p_municipality_id: DEFAULT_MUNICIPALITY_ID,
        p_location: locationFilter || null,
        p_urgency: onRequests ? urgencyFilter || null : null,
        p_created_after: onRequests ? createdAfter : null,
        p_offset: discoveryOffset,
        p_limit: 24
      });
      if (request !== discoveryRequest.current) return;
      setDiscoveryLoading(false);
      if (searchError) {
        setDiscoveryFailed(true);
        setError('Não foi possível carregar as publicações. Tente novamente.');
        return;
      }
      const page = (data || []).map(fromDatabase);
      setDiscoveryListings(previous => discoveryOffset === 0
        ? page
        : [...previous, ...page.filter(entry => !previous.some(existing => existing.id === entry.id))]);
      setDiscoveryHasMore(page.length === 24);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      discoveryRequest.current += 1;
    };
  }, [onExplore, onCommunity, onRequests, category, query, locationFilter, urgencyFilter, dateFilter, discoveryOffset, communityFilter, discoveryVersion]);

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
    if (!supabase || !session) { setCpfStatus('unknown'); return; }
    let active = true;
    setCpfStatus('loading');
    supabase.rpc('has_registered_cpf').then(({ data, error: cpfError }) => {
      if (!active) return;
      setCpfStatus(cpfError ? 'error' : data ? 'registered' : 'missing');
    });
    return () => { active = false; };
  }, [session?.user.id, cpfVersion]);

  useEffect(() => {
    // Saved publications may be older than anything loaded elsewhere, so fetch them by id.
    if (!supabase || !session || !onFavorites) {
      setFavoritesLoading(false);
      return;
    }
    const key = favorites.join(',');
    if (!favorites.length) {
      setFavoriteListings([]);
      setFavoritesFetchedKey(key);
      setFavoritesLoading(false);
      setFavoritesFailed(false);
      return;
    }
    let active = true;
    setFavoritesLoading(true);
    setFavoritesFailed(false);
    supabase.from('publications')
      .select(publicationColumns)
      .in('id', favorites)
      .eq('municipality_id', DEFAULT_MUNICIPALITY_ID)
      .order('created_at', { ascending: false })
      .then(({ data, error: favoritesError }) => {
        if (!active) return;
        if (favoritesError) {
          setFavoritesFailed(true);
          setError('Não foi possível carregar seus salvos.');
        } else {
          setFavoriteListings(data.map(fromDatabase));
          setFavoritesFetchedKey(key);
        }
        setFavoritesLoading(false);
      });
    return () => { active = false; };
  }, [onFavorites, session?.user.id, favorites, favoritesVersion]);

  useEffect(() => {
    if (!supabase || !session || !onProfile) {
      setMyPublications([]);
      setMyPublicationsLoading(false);
      return;
    }
    let active = true;
    setMyPublicationsLoading(true);
    supabase.from('publications')
      .select(publicationColumns)
      .eq('author_id', session.user.id)
      .eq('municipality_id', DEFAULT_MUNICIPALITY_ID)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data, error: publicationsError }) => {
        if (!active) return;
        if (publicationsError) setError('Não foi possível carregar suas publicações.');
        else setMyPublications(data.map(fromDatabase));
        setMyPublicationsLoading(false);
      });
    return () => { active = false; };
  }, [session, onProfile]);

  useEffect(() => {
    if (isDemo) {
      setNotificationCount(demo.activity.length);
      return;
    }
    if (!supabase || !session) {
      setNotifications([]);
      setNotificationCount(0);
      setNotificationsLoading(false);
      return;
    }
    let active = true;
    const refresh = async () => {
      if (onNotifications) setNotificationsLoading(true);
      const countRequest = supabase.from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null);
      const listRequest = onNotifications
        ? supabase.from('notifications')
          .select('id,notification_type,entity_id,title,message,created_at,read_at')
          .order('created_at', { ascending: false })
          .limit(50)
        : Promise.resolve({ data: [], error: null });
      const [countResult, listResult] = await Promise.all([countRequest, listRequest]);
      if (!active) return;
      if (countResult.error || listResult.error) {
        setError('Não foi possível carregar suas notificações.');
        if (onNotifications) setNotificationsLoading(false);
        return;
      }
      setNotificationCount(countResult.count || 0);
      if (onNotifications) {
        setNotifications(listResult.data || []);
        setNotificationsLoading(false);
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [session?.user.id, onNotifications, notificationVersion, demo.activity.length]);

  useEffect(() => {
    if ((!onProfile && !onAnswers) || !isDemo && (!supabase || !session)) {
      setMyResponses([]);
      setMyResponsesLoading(false);
      return;
    }
    if (isDemo) {
      const requestTitles = new Map(
        [...demoListings, ...demo.publications].map(publication => [publication.id, publication.title])
      );
      setMyResponses(demo.responses.map(response => ({
        response_id: response.id,
        request_id: response.requestId,
        request_title: requestTitles.get(response.requestId) || 'Pedido removido',
        request_status: 'open',
        message: response.message,
        response_status: 'active',
        created_at: response.created_at
      })));
      setMyResponsesLoading(false);
      return;
    }
    let active = true;
    setMyResponsesLoading(true);
    supabase.rpc('get_my_community_responses').then(({ data, error: responseError }) => {
      if (!active) return;
      if (responseError) setError('Não foi possível carregar suas respostas.');
      else setMyResponses(data || []);
      setMyResponsesLoading(false);
    });
    return () => { active = false; };
  }, [session?.user.id, onProfile, onAnswers, demo.responses, demo.publications]);

  useEffect(() => {
    const hasDraft = Boolean(form.title || form.description || form.category || form.location);
    const result = hasDraft
      ? writeLocalValue('publication-draft', JSON.stringify(form))
      : removeLocalValue('publication-draft');
    if (result.error) setError('Não foi possível salvar o rascunho neste aparelho. Verifique o armazenamento do navegador.');
  }, [form]);
  useEffect(() => {
    const safeDraft = { ...requestForm };
    delete safeDraft.whatsapp;
    const hasDraft = Boolean(safeDraft.title || safeDraft.description || safeDraft.category || safeDraft.location || safeDraft.budget);
    const result = hasDraft
      ? writeLocalValue('community-request-draft', JSON.stringify(safeDraft))
      : removeLocalValue('community-request-draft');
    if (result.error) setError('Não foi possível salvar o rascunho do pedido neste aparelho.');
  }, [requestForm]);
  const visibleListings = useMemo(() => {
    if (isDemo) return [...demo.publications, ...listings];
    const entries = [...listings];
    for (const entry of [...discoveryListings, ...topListings]) if (!entries.some(existing => existing.id === entry.id)) entries.push(entry);
    if (directListing && !entries.some(entry => entry.id === directListing.id)) entries.push(directListing);
    return entries;
  }, [demo.publications, listings, discoveryListings, topListings, directListing]);
  const ratingSummaries = useMemo(() => isDemo
    ? Object.fromEntries(visibleListings.filter(isRateable).map(entry => [entry.id, demoSummary(entry, demo.ratings[entry.id])]))
    : ratingStatus === 'ready' ? summaries : Object.fromEntries(visibleListings.filter(isRateable).map(entry => [entry.id, { status: ratingStatus }])),
  [visibleListings, demo.ratings, summaries, ratingStatus]);
  const savedFavorites = isDemo ? demo.favorites : favorites;
  const savedEntries = (isDemo ? visibleListings : favoriteListings).filter(entry => savedFavorites.includes(entry.id));
  const unavailableFavorites = savedFavorites.length - savedEntries.length;
  const favoritesBusy = !isDemo && (favoritesLoading || favoritesFetchedKey !== favorites.join(','));
  const filtered = useMemo(() => isDemo
    ? filterListings(visibleListings, category, query)
    : discoveryListings, [visibleListings, discoveryListings, category, query]);
  const communityEntries = useMemo(() => {
    if (!isDemo) return discoveryListings;
    return filterListings(visibleListings, '', query).filter(entry => {
      if (communityFilter === 'all') return true;
      if (communityFilter === 'pedidos') return entry.type === 'pedido';
      return entry.category === communityFilter;
    });
  }, [visibleListings, discoveryListings, query, communityFilter]);
  const requestListings = useMemo(() => {
    if (!isDemo) return discoveryListings;
    return filterListings(visibleListings, category, query).filter(entry => {
      if (entry.type !== 'pedido' || !['open', 'in_progress', undefined].includes(entry.request_status)) return false;
      if (locationFilter && !normalize(entry.location || '').includes(normalize(locationFilter))) return false;
      if (urgencyFilter && entry.request_urgency !== urgencyFilter) return false;
      if (dateFilter && (!entry.created_at || new Date(entry.created_at) < new Date(`${dateFilter}T00:00:00.000Z`))) return false;
      return true;
    });
  }, [visibleListings, discoveryListings, category, query, locationFilter, urgencyFilter, dateFilter]);
  const item = route.startsWith('/publicacao/') ? visibleListings.find(entry => entry.id === decodeURIComponent(route.split('/')[2])) : null;
  const requestStatus = item?.type === 'pedido' ? item.request_status || 'open' : '';
  const isRequestOwner = item?.type === 'pedido' && (isDemo ? Boolean(item.localOnly) : Boolean(session && item.author_id === session.user.id));
  const requestContactUrl = item?.type === 'pedido' && !isRequestOwner && ['open', 'in_progress'].includes(requestStatus)
    ? createWhatsAppUrl(item.contact_whatsapp, `Olá! Vi seu pedido no Conecta Ponto: ${item.title}. Posso ajudar.`)
    : null;
  const openRequests = isDemo
    ? visibleListings.filter(entry => entry.type === 'pedido' && ['open', 'in_progress', undefined].includes(entry.request_status))
    : homeContent.requests;
  const promotions = isDemo ? visibleListings.filter(entry => entry.category === 'promocoes' && entry.type !== 'pedido') : homeContent.promotions;
  const events = isDemo ? visibleListings.filter(entry => entry.category === 'eventos') : homeContent.events;
  const opportunities = isDemo ? visibleListings.filter(entry => entry.category === 'empregos') : homeContent.opportunities;
  const announcements = isDemo ? visibleListings.filter(entry => entry.category === 'avisos') : homeContent.notices;
  const homeBusinesses = isDemo
    ? visibleListings.filter(entry => ['comercio', 'servicos'].includes(entry.category) && entry.type !== 'pedido')
    : [...homeContent.commerce, ...homeContent.services].filter(entry => entry.type !== 'pedido');
  const homeFeatured = isDemo
    ? rankedListings(homeBusinesses, ratingSummaries).slice(0, 4)
    : topListings.length ? topListings : homeBusinesses;
  const recentActivity = isDemo
    ? [...demo.publications, ...demoListings.filter(entry => ['avisos', 'eventos', 'empregos', 'promocoes', 'classificados', 'comunidade'].includes(entry.category))]
    : [...promotions, ...opportunities, ...events, ...announcements, ...homeContent.recent]
      .filter((entry, index, entries) => entries.findIndex(item => item.id === entry.id) === index)
      .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0));

  useEffect(() => {
    if (!item || item.type !== 'pedido') {
      setRequestResponses([]);
      setResponsesLoading(false);
      return;
    }
    if (isDemo) {
      setRequestResponses(demo.responses.filter(response => response.requestId === item.id));
      setResponseCount(demo.responses.filter(response => response.requestId === item.id).length);
      setHasResponded(demo.responses.some(response => response.requestId === item.id));
      setResponsesLoading(false);
      return;
    }
    if (!supabase) return;
    let active = true;
    setResponsesLoading(true);
    const countRequest = supabase.rpc('get_request_response_count', { p_request_id: item.id });
    const responseRequest = session
      ? supabase.from('request_responses')
        .select('id,request_id,message,contact_whatsapp,created_at,status')
        .eq('request_id', item.id)
        .eq('status', 'active')
        .order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null });
    const hasResponseRequest = session && !isRequestOwner
      ? supabase.rpc('has_responded_to_request', { p_request_id: item.id })
      : Promise.resolve({ data: false, error: null });
    Promise.all([countRequest, responseRequest, hasResponseRequest]).then(([countResult, responseResult, hasResponseResult]) => {
      if (!active) return;
      if (countResult.error || responseResult.error || hasResponseResult.error) setError('Não foi possível carregar as informações das respostas deste pedido.');
      else {
        setResponseCount(countResult.data || 0);
        setRequestResponses(responseResult.data || []);
        setHasResponded(Boolean(hasResponseResult.data));
      }
      setResponsesLoading(false);
    });
    return () => { active = false; };
  }, [item?.id, item?.type, isRequestOwner, session?.user.id, demo.responses, responsesVersion]);

  useEffect(() => {
    if (!supabase || loading || !route.startsWith('/publicacao/')) { setDetailLoading(false); return; }
    const id = decodeURIComponent(route.split('/')[2]);
    if (listings.some(entry => entry.id === id) || topListings.some(entry => entry.id === id) || directListing?.id === id) { setDetailLoading(false); return; }
    let active = true;
    setDetailLoading(true);
    supabase.from('publications').select(publicationColumns).eq('id', id).eq('municipality_id', DEFAULT_MUNICIPALITY_ID).maybeSingle()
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
      ids.length ?       supabase.from('publication_rating_summaries').select('id,rating_count,rating_total').in('id', ids) : Promise.resolve({ data: [], error: null }),
      supabase.from('publication_rating_summaries').select('id,municipality_id,title,description,category,type,location,created_at,author_id,rating_count,rating_total,contact_whatsapp').eq('municipality_id', DEFAULT_MUNICIPALITY_ID).gt('rating_count', 0).order('rank_score', { ascending: false }).order('rating_count', { ascending: false }).order('id').limit(4)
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
    if (supabase && !loading) refreshRatings([...listings, ...discoveryListings, ...(directListing ? [directListing] : [])]);
  }, [listings, discoveryListings, directListing, loading]);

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
    if (saveError) { if (!cpfMissing(saveError)) setError('Não foi possível salvar sua avaliação. Você não pode avaliar seu próprio anúncio.'); setRatingSaving(false); return; }
    setOwnRating(selectedRating);
    if (await refreshRatings([...listings, ...discoveryListings, item])) setNotice('Sua avaliação foi salva. Obrigado!');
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
    if (await refreshRatings([...listings, ...discoveryListings, item])) setNotice('Sua avaliação foi retirada.');
    else setNotice('Sua avaliação foi retirada, mas não foi possível atualizar as notas na tela.');
    setRatingSaving(false);
  }

  function explore(selected = '', search = '', filters = {}) {
    const preserveScroll = Boolean(filters.preserveScroll);
    const selectedLocation = filters.location ?? (route === '/explorar' ? locationFilter : '');
    const selectedUrgency = filters.urgency ?? (route === '/explorar' ? urgencyFilter : '');
    const selectedDate = filters.createdAfter ?? (route === '/explorar' ? dateFilter : '');
    setCategory(selected);
    setQuery(search);
    setLocationFilter(selectedLocation);
    setUrgencyFilter(selectedUrgency);
    setDateFilter(selectedDate);
    setDiscoveryOffset(0);
    const url = new URL(createDiscoveryUrl(window.location.origin, {
      query: search,
      category: selected,
      location: selectedLocation,
      urgency: selectedUrgency,
      createdAfter: selectedDate
    }));
    navigate(`${url.pathname}${url.search}`, { preserveScroll });
  }

  function clearExplore() {
    explore('', '', { location: '', urgency: '', createdAfter: '' });
  }

  function openCommunity(filter = 'all') {
    if (filter === 'pedidos') {
      setCommunityFilter('pedidos');
      setCategory('');
      setQuery('');
      setLocationFilter('');
      setUrgencyFilter('');
      setDateFilter('');
      setDiscoveryOffset(0);
      navigate('/pedidos');
      return;
    }
    setCommunityFilter(filter);
    setCategory('');
    setQuery('');
    setLocationFilter('');
    setUrgencyFilter('');
    setDateFilter('');
    setDiscoveryOffset(0);
    navigate('/comunidade');
  }

  function applyRequestFilters() {
    setDiscoveryOffset(0);
    const url = new URL(createDiscoveryUrl(window.location.origin, {
      query,
      category,
      location: locationFilter,
      urgency: urgencyFilter,
      createdAfter: dateFilter,
      path: '/pedidos'
    }));
    navigate(`${url.pathname}${url.search}`);
  }

  function startRequest(search = '') {
    const rawTitle = search.trim()
      ? /^preciso de\b/i.test(search.trim()) ? search.trim() : `Preciso de ${search.trim()}`
      : '';
    const title = rawTitle.slice(0, 100);
    setRequestForm({ ...emptyRequestForm, title, category: categories.some(item => item.id === category) ? category : '' });
    setRequestFormErrors({});
    setRequestEditingId('');
    navigate('/publicar/pedido');
  }

  function startEditRequest(entry) {
    if (!entry || entry.type !== 'pedido') return;
    setRequestForm(requestDraftFromEntry(entry));
    setRequestFormErrors({});
    setRequestEditingId(entry.id);
    navigate(`/publicar/pedido?editar=${encodeURIComponent(entry.id)}`);
  }

  function startPublication(selectedCategory, type = 'oferta') {
    setForm(previous => ({ ...previous, category: selectedCategory, type }));
    setFormErrors({});
    setShowWhatsApp(false);
    setWhatsApp('');
    navigate('/publicar/publicacao');
  }

  async function submitRequest(event) {
    event.preventDefault();
    const errors = {};
    const title = requestForm.title.trim();
    const description = requestForm.description.trim();
    const budget = requestForm.budget.trim() ? Number(requestForm.budget.replace(',', '.')) : null;
    const expirationDays = Number(requestForm.expirationDays);
    const preferredAtDate = requestForm.preferredAt ? new Date(requestForm.preferredAt) : null;
    const preferredAt = preferredAtDate && !Number.isNaN(preferredAtDate.getTime())
      ? preferredAtDate.toISOString()
      : null;
    const contact = requestForm.shareWhatsApp ? normalizeWhatsApp(requestForm.whatsapp) : null;
    if (title.length < 5 || title.length > 100) errors.title = 'Escreva um título entre 5 e 100 caracteres.';
    if (description.length < 20 || description.length > 2000) errors.description = 'Conte um pouco mais, usando de 20 a 2.000 caracteres.';
    if (!categories.some(item => item.id === requestForm.category)) errors.category = 'Escolha uma categoria.';
    if (requestForm.location.length > 100) errors.location = 'Use até 100 caracteres para o bairro ou comunidade.';
    if (requestForm.budget.trim() && (!Number.isFinite(budget) || budget < 0)) errors.budget = 'Informe um valor válido ou deixe em branco.';
    if (!Number.isInteger(expirationDays) || expirationDays < 1 || expirationDays > 90) errors.expirationDays = 'Escolha um prazo entre 1 e 90 dias.';
    if (requestForm.preferredAt && (!preferredAt || new Date(preferredAt) <= new Date())) errors.preferredAt = 'Escolha uma data futura.';
    if (requestForm.shareWhatsApp && !contact) errors.whatsapp = 'Informe um número brasileiro válido com DDD.';
    if (requestForm.preferredContact === 'whatsapp' && !requestForm.shareWhatsApp) errors.whatsapp = 'Para receber contato pelo WhatsApp, autorize a exibição do seu número.';
    setRequestFormErrors(errors);
    if (Object.keys(errors).length) return;
    if (!isDemo && (!session || !supabase)) {
      setNotice('Entre com sua conta Google para publicar o pedido. O rascunho ficará salvo neste aparelho.');
      if (supabase) await signIn();
      return;
    }

    setRequestSaving(true);
    const request = {
      municipality_id: DEFAULT_MUNICIPALITY_ID,
      title,
      description,
      category: requestForm.category,
      location: requestForm.location.trim(),
      type: 'pedido',
      request_status: 'open',
      request_urgency: requestForm.urgency,
      request_budget: budget,
      request_preferred_at: preferredAt,
      request_preferred_contact: requestForm.preferredContact,
      contact_whatsapp: contact,
      expires_at: new Date(Date.now() + expirationDays * 86400000).toISOString()
    };
    if (isDemo) {
      if (requestEditingId) {
        const updated = { ...request, contact_whatsapp: null, id: requestEditingId, localOnly: true };
        const publications = demo.publications.map(publication => publication.id === requestEditingId
          ? { ...publication, ...updated, request_status: publication.request_status }
          : publication);
        if (saveDemo({ ...demo, publications })) {
          setRequestForm(emptyRequestForm);
          setRequestEditingId('');
          setNotice('Seu pedido de demonstração foi atualizado só neste aparelho.');
          navigate(`/publicacao/${requestEditingId}`);
        }
        setRequestSaving(false);
        return;
      }
      const created = {
        ...request,
        contact_whatsapp: null,
        id: `pedido-${crypto.randomUUID()}`,
        created_at: new Date().toISOString(),
        localOnly: true
      };
      if (saveDemo({
        ...demo,
        publications: [created, ...demo.publications],
        activity: ['Seu pedido de demonstração foi salvo só neste aparelho.', ...demo.activity]
      })) {
        setRequestForm(emptyRequestForm);
        if (removeLocalValue('community-request-draft').error) setError('Seu pedido foi salvo, mas não foi possível apagar o rascunho neste aparelho.');
        setNotice(requestForm.shareWhatsApp
          ? 'Pedido de demonstração salvo neste aparelho. O WhatsApp não foi armazenado nem enviado.'
          : 'Pedido de demonstração salvo neste aparelho. Ninguém mais pode vê-lo.');
        navigate(`/publicacao/${created.id}`);
      }
      setRequestSaving(false);
      return;
    }

    const result = requestEditingId
      ? await supabase.rpc('update_community_request', {
        p_request_id: requestEditingId,
        p_title: title,
        p_description: description,
        p_category: requestForm.category,
        p_municipality_id: DEFAULT_MUNICIPALITY_ID,
        p_location: requestForm.location.trim(),
        p_urgency: requestForm.urgency,
        p_budget: budget,
        p_preferred_at: preferredAt,
        p_expiration_days: expirationDays,
        p_preferred_contact: requestForm.preferredContact,
        p_contact_whatsapp: contact
      })
      : await supabase.rpc('create_community_request_v2', {
        p_title: title,
        p_description: description,
        p_category: requestForm.category,
        p_municipality_id: DEFAULT_MUNICIPALITY_ID,
        p_location: requestForm.location.trim(),
        p_urgency: requestForm.urgency,
        p_budget: budget,
        p_preferred_at: preferredAt,
        p_expiration_days: expirationDays,
        p_preferred_contact: requestForm.preferredContact,
        p_contact_whatsapp: contact
      });
    if (result.error) {
      if (!cpfMissing(result.error)) setError(requestEditingId
        ? 'Não foi possível atualizar seu pedido. Verifique se ele ainda está aberto.'
        : 'Não foi possível publicar seu pedido. Revise as informações e tente novamente.');
      setRequestSaving(false);
      return;
    }
    const createdId = requestEditingId || result.data;
    const existing = requestEditingId ? visibleListings.find(entry => entry.id === requestEditingId) : null;
    const created = {
      ...request,
      id: createdId,
      author_id: session.user.id,
      status: 'active',
      // update_community_request keeps the current status; only a new request starts open.
      request_status: existing?.request_status || 'open',
      created_at: existing?.created_at || new Date().toISOString()
    };
    const updateEntries = entries => requestEditingId
      ? entries.map(entry => entry.id === createdId ? { ...entry, ...created } : entry)
      : [created, ...entries.filter(entry => entry.id !== createdId)];
    setListings(updateEntries);
    setDiscoveryListings(updateEntries);
    setDirectListing(created);
    setRequestForm(emptyRequestForm);
    setRequestFormErrors({});
    setRequestEditingId('');
    if (removeLocalValue('community-request-draft').error) setError('Seu pedido foi publicado, mas não foi possível apagar o rascunho neste aparelho.');
    setRequestSaving(false);
    setNotice(requestEditingId ? 'Seu pedido foi atualizado.' : 'Seu pedido já está disponível para a comunidade.');
    navigate(`/publicacao/${createdId}`);
  }

  async function submitRequestResponse(event) {
    event.preventDefault();
    if (!item || item.type !== 'pedido') return;
    const message = responseMessage.trim();
    const contact = shareResponseWhatsApp ? normalizeWhatsApp(responseWhatsApp) : null;
    if (message.length < 10 || message.length > 1000) {
      setError('Escreva uma resposta entre 10 e 1.000 caracteres.');
      return;
    }
    if (shareResponseWhatsApp && !contact) {
      setError('Informe um número brasileiro válido com DDD para compartilhar seu WhatsApp.');
      return;
    }
    if (!isDemo && (!session || !supabase)) {
      setNotice('Entre com sua conta Google para responder a este pedido.');
      if (supabase) await signIn();
      return;
    }
    setResponseSaving(true);
    if (isDemo) {
      const response = {
        id: `resposta-${crypto.randomUUID()}`,
        requestId: item.id,
        message,
        contact_whatsapp: null,
        status: 'active',
        created_at: new Date().toISOString(),
        localOnly: true
      };
      if (saveDemo({ ...demo, responses: [...demo.responses, response] })) {
        setResponseMessage('');
        setResponseWhatsApp('');
        setShareResponseWhatsApp(false);
        setNotice(shareResponseWhatsApp
          ? 'Resposta de demonstração salva neste aparelho. O WhatsApp não foi armazenado nem enviado.'
          : 'Resposta de demonstração salva só neste aparelho.');
        setResponsesVersion(version => version + 1);
        setHasResponded(true);
        setResponseCount(count => count + 1);
      }
      setResponseSaving(false);
      return;
    }
    const { error: responseError } = await supabase.rpc('create_community_request_response', {
      p_request_id: item.id,
      p_message: message,
      p_contact_whatsapp: contact
    });
    if (responseError) {
      if (!cpfMissing(responseError)) setError(responseError.code === '23505'
        ? 'Você já respondeu a este pedido.'
        : 'Não foi possível enviar sua resposta. O pedido pode ter sido encerrado.');
      setResponseSaving(false);
      return;
    }
    setResponseMessage('');
    setResponseWhatsApp('');
    setShareResponseWhatsApp(false);
    setResponseSaving(false);
    setNotice('Sua resposta foi enviada ao pedido.');
    setHasResponded(true);
    setResponseCount(count => count + 1);
    setNotificationVersion(version => version + 1);
    setResponsesVersion(version => version + 1);
  }

  async function withdrawRequestResponse(responseId) {
    if (!responseId) return;
    if (isDemo) {
      const responses = demo.responses.filter(response => response.id !== responseId);
      if (saveDemo({ ...demo, responses })) {
        setHasResponded(false);
        setResponseCount(responses.filter(response => response.requestId === item?.id).length);
        setMyResponses(previous => previous.filter(response => response.response_id !== responseId));
        setResponsesVersion(version => version + 1);
      }
      return;
    }
    if (!supabase || !session) return;
    setResponseWithdrawSaving(true);
    const { error: withdrawError } = await supabase.rpc('withdraw_community_request_response', { p_response_id: responseId });
    if (withdrawError) setError('Não foi possível retirar sua resposta.');
    else {
      setHasResponded(false);
      setResponseCount(count => Math.max(0, count - 1));
      setMyResponses(previous => previous.filter(response => response.response_id !== responseId));
      setResponsesVersion(version => version + 1);
      setNotice('Sua resposta foi retirada.');
    }
    setResponseWithdrawSaving(false);
  }

  async function changeRequestStatus(entry, status) {
    if (!entry || entry.type !== 'pedido') return;
    if (isDemo) {
      const publications = demo.publications.map(publication =>
        publication.id === entry.id ? { ...publication, request_status: status } : publication);
      if (saveDemo({ ...demo, publications })) {
        setDirectListing(previous => previous?.id === entry.id ? { ...previous, request_status: status } : previous);
        setNotice(status === 'resolved' ? 'Pedido marcado como resolvido neste aparelho.' : 'Situação do pedido atualizada neste aparelho.');
      }
      return;
    }
    if (!session || !supabase) { setNotice('Entre com sua conta para atualizar seu pedido.'); return; }
    const { error: statusError } = await supabase.rpc('set_community_request_status', {
      p_request_id: entry.id,
      p_status: status
    });
    if (statusError) {
      setError('Não foi possível atualizar o pedido. Apenas quem publicou pode mudar a situação.');
      return;
    }
    const update = publication => publication.id === entry.id ? { ...publication, request_status: status } : publication;
    setListings(previous => previous.map(update));
    setDiscoveryListings(previous => previous.map(update));
    setDirectListing(previous => previous?.id === entry.id ? update(previous) : previous);
    setNotificationVersion(version => version + 1);
    setNotice(status === 'resolved' ? 'Pedido marcado como resolvido.' : 'Situação do pedido atualizada.');
  }

  async function renewRequest(entry) {
    if (!entry || entry.type !== 'pedido') return;
    if (isDemo) {
      const publications = demo.publications.map(publication => publication.id === entry.id
        ? { ...publication, request_status: 'open', expires_at: new Date(Date.now() + 30 * 86400000).toISOString() }
        : publication);
      if (saveDemo({ ...demo, publications })) {
        setDirectListing(previous => previous?.id === entry.id ? { ...previous, request_status: 'open' } : previous);
        setNotice('Pedido reaberto por mais 30 dias neste aparelho.');
      }
      return;
    }
    if (!supabase || !session) return;
    const { error: renewError } = await supabase.rpc('renew_community_request', {
      p_request_id: entry.id,
      p_expiration_days: 30
    });
    if (renewError) {
      setError('Não foi possível reabrir seu pedido.');
      return;
    }
    const update = publication => publication.id === entry.id
      ? { ...publication, request_status: 'open', expires_at: new Date(Date.now() + 30 * 86400000).toISOString() }
      : publication;
    setListings(previous => previous.map(update));
    setDiscoveryListings(previous => previous.map(update));
    setDirectListing(previous => previous?.id === entry.id ? update(previous) : previous);
    setNotificationVersion(version => version + 1);
    setNotice('Seu pedido foi reaberto por mais 30 dias.');
  }

  async function markNotificationRead(notification) {
    if (!notification || notification.read_at || !supabase || !session) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from('notifications')
      .update({ read_at: readAt })
      .eq('id', notification.id);
    if (updateError) {
      setError('Não foi possível marcar esta notificação como lida.');
      return;
    }
    setNotifications(previous => previous.map(item => item.id === notification.id ? { ...item, read_at: readAt } : item));
    setNotificationCount(count => Math.max(0, count - 1));
  }

  async function markAllNotificationsRead() {
    if (!supabase || !session || !notificationCount) return;
    const { error: updateError } = await supabase.from('notifications')
      .update({ read_at: new Date().toISOString() })
      .is('read_at', null);
    if (updateError) {
      setError('Não foi possível marcar as notificações como lidas.');
      return;
    }
    setNotifications(previous => previous.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
    setNotificationCount(0);
  }

  function followNotification(notification) {
    if (!notification) return;
    if (!notification.read_at) markNotificationRead(notification);
    navigate(notification.entity_id ? `/publicacao/${notification.entity_id}` : '/pedidos');
  }

  async function signIn() {
    if (!supabase) { setNotice('O login não está disponível na demonstração. Configure o Supabase para continuar.'); return; }
    const redirect = onServicePublish || onRequestPublish || onGeneralPublish || onCommunity || onRequests || onAnswers || onNotifications || onFavorites || onProfileSettings || route.startsWith('/publicacao/')
      ? `${route}${routeSearch}`
      : '/perfil';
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
      favorites: demo.favorites.filter(id => id !== entry.id),
      responses: demo.responses.filter(response => response.requestId !== entry.id)
    };
    if (saveDemo(next)) {
      setNotice('Exemplo apagado deste aparelho.');
      navigate('/explorar');
    }
  }

  async function share(entry) {
    if (isDemo) { setNotice('Publicações de demonstração não podem ser compartilhadas como conteúdo real.'); return; }
    if (entry.status === 'pending') { setNotice('Esta publicação ainda não está disponível para compartilhamento.'); return; }
    const url = createPublicationUrl(window.location.origin, entry.id);
    try {
      if (navigator.share) await navigator.share({ title: entry.title, text: `Confira no Conecta Ponto: ${entry.title}`, url });
      else { await navigator.clipboard.writeText(url); setNotice('Link copiado para compartilhar.'); }
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setError('Não foi possível compartilhar o link.');
    }
  }

  function shareOnWhatsApp(entry) {
    if (isDemo || entry.status === 'pending') {
      setNotice('Somente publicações reais e aprovadas podem ser compartilhadas.');
      return;
    }
    const url = createPublicationUrl(window.location.origin, entry.id);
    const actionUrl = createWhatsAppShareUrl(`Confira no Conecta Ponto: ${entry.title} ${url}`);
    if (actionUrl) window.open(actionUrl, '_blank', 'noopener,noreferrer');
  }

  async function shareDiscovery() {
    const url = new URL(createDiscoveryUrl(window.location.origin, {
      query,
      category,
      location: locationFilter,
      urgency: urgencyFilter,
      createdAfter: dateFilter,
      path: route === '/pedidos' ? '/pedidos' : '/explorar'
    }));
    try {
      if (navigator.share) await navigator.share({ title: 'Descoberta local · Conecta Ponto', url: url.toString() });
      else {
        await navigator.clipboard.writeText(url.toString());
        setNotice('Link desta busca copiado.');
      }
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setError('Não foi possível compartilhar esta busca.');
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!onServicePublish && form.category === 'servicos' && form.type === 'oferta') {
      navigate('/oferecer-servico');
      setNotice('Termine de preencher seu serviço aqui.');
      return;
    }
    const submission = onServicePublish
      ? { ...form, category: 'servicos', type: 'oferta' }
      : { ...form, type: form.type === 'anuncio' ? 'anuncio' : 'oferta' };
    const errors = validateListing(submission);
    const contactablePublication = ['oferta', 'anuncio'].includes(submission.type)
      && categories.some(item => item.id === submission.category);
    const contact = (onServicePublish || onGeneralPublish && contactablePublication) && showWhatsApp
      ? normalizeWhatsApp(whatsApp)
      : null;
    if ((onServicePublish || onGeneralPublish && contactablePublication) && showWhatsApp && !contact) errors.whatsapp = 'Digite um número brasileiro válido com DDD.';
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
      ...(contact ? { contact_whatsapp: contact } : {})
    };
    const { data: created, error: saveError } = await supabase.from('publications')
      .insert(payload)
      .select('id,title,description,category,type,location,created_at,author_id,status,contact_whatsapp,request_status,request_urgency,request_budget,request_preferred_contact')
      .single();
    setSaving(false);
    if (saveError) {
      if (!cpfMissing(saveError)) setError(onServicePublish && saveError.code === 'P0001'
        ? 'Não foi possível registrar o endereço de rede com segurança. Seu serviço não foi publicado. Tente novamente ou procure o administrador.'
        : 'Não foi possível enviar sua publicação. Tente novamente.');
      return;
    }
    setForm({ title: '', description: '', category: '', type: 'oferta', location: '' });
    setShowWhatsApp(false); setWhatsApp('');
    const draftClear = removeLocalValue('publication-draft');
    if (draftClear.error) setError('Sua publicação foi enviada, mas não foi possível apagar o rascunho salvo neste aparelho.');
    const saved = fromDatabase(created);
    setListings(previous => [saved, ...previous.filter(entry => entry.id !== saved.id)]);
    setMyPublications(previous => [saved, ...previous.filter(entry => entry.id !== saved.id)]);
    setNotice(onServicePublish
      ? 'Seu serviço foi publicado! Ele pode receber avaliações com o tempo.'
      : 'Sua publicação já está disponível para a comunidade.');
    navigate(`/publicacao/${saved.id}`);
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
          <button className={onPublish || onRequestPublish || onGeneralPublish || onServicePublish ? 'active' : ''} onClick={() => navigate('/publicar')}><CirclePlus /> Publicar</button>
          <button className={onCommunity || onRequests ? 'active' : ''} onClick={() => openCommunity()}><UsersRound /> Comunidade</button>
        </nav>
        <div className="header-actions">
          <button className="icon-button notification-button" onClick={() => navigate('/notificacoes')} aria-label={`Notificações${notificationCount ? `, ${notificationCount} não lidas` : ''}`}>
            <Bell />
            {notificationCount > 0 && <span className="notification-badge">{notificationCount > 99 ? '99+' : notificationCount}</span>}
          </button>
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
        <section className={`hero ${onHome ? 'home-hero' : ''}`}>
          <div className="hero-content">
            <div className="location-pill"><MapPin size={15} fill="currentColor" /> Ponto Chique <span>·</span> Minas Gerais</div>
            <p className="eyebrow hero-eyebrow">JUNTOS, MAIS PERTO DE TUDO</p>
            <h1>{onHome ? <>Olá, vizinho!<br /><em>O que você precisa hoje?</em></> : <>O que você está<br /><em>procurando hoje?</em></>}</h1>
            <p>{onHome ? 'Tudo o que você precisa, mais perto de você.' : 'Encontre oportunidades, peça ajuda e compartilhe com Ponto Chique.'}</p>
            <form className="search-box" onSubmit={event => { event.preventDefault(); explore(category, query); }}>
              <Search size={20} aria-hidden="true" />
              <input aria-label="Buscar no Conecta Ponto" value={query} onChange={event => { setQuery(event.target.value); setDiscoveryOffset(0); }} placeholder="Comércio, serviço, produto, vaga..." />
              <button type="submit">Buscar <ArrowRight size={17} /></button>
            </form>
          </div>
          <div className="hero-caption"><MapPin size={13} /> Nossa cidade, nosso lugar.</div>
        </section>

        {!onHome && <section className="quick-actions" aria-label="Como podemos ajudar?">
            <button onClick={() => startRequest(query)} className="quick-action need"><span className="quick-icon"><MessageCircle /></span><span><strong>Preciso de...</strong><small>Peça ajuda à comunidade</small></span><ArrowRight className="quick-arrow" /></button>
            <button onClick={() => navigate('/publicar')} className="quick-action offer"><span className="quick-icon"><Heart /></span><span><strong>Quero compartilhar</strong><small>Publique uma oferta ou novidade</small></span><ArrowRight className="quick-arrow" /></button>
          </section>}

        <section className={`categories-section ${onHome ? 'home-categories' : ''}`}>
          <div className="section-heading compact"><div><p className="eyebrow">ENCONTRE O QUE PRECISA</p><h2>Explore por categoria</h2></div><button className="text-link" onClick={() => explore('', '', { preserveScroll: true })}>Ver tudo <ArrowRight size={16} /></button></div>
          <div className="category-grid">{(onHome ? categories.filter(cat => homeCategoryIds.includes(cat.id)) : categories).map(cat => {
            const Icon = icons[cat.icon];
            return <button key={cat.id} className={`category-item ${category === cat.id ? 'selected' : ''}`} onClick={() => explore(cat.id, '', { preserveScroll: true })}>
              <span className={`category-icon ${cat.color}`}><Icon size={22} strokeWidth={1.8} /></span><span>{cat.short || cat.name}</span>
            </button>;
          })}</div>
        </section>

        {onHome && <section className="home-request-cta" aria-label="Pedir ajuda à comunidade">
          <span className="home-request-icon"><MessageCircle size={24} /></span>
          <div><p className="eyebrow">PRECISO DE...</p><h2>Peça ajuda à comunidade</h2><p>Encontre alguém que possa ajudar você.</p></div>
          <button className="home-request-button" onClick={() => startRequest(query)}>Começar agora <ArrowRight size={17} /></button>
        </section>}

        <div className={`content-grid ${onHome ? 'dashboard-grid' : 'explore-grid'}`}>
          <div className="primary-content">
            {onHome ? <>
              <section className="listing-section">
                <div className="section-heading"><div><p className="eyebrow">PRECISO DE...</p><h2>Pedidos da comunidade</h2><p>Ajude alguém da cidade ou conte o que você está procurando.</p></div><button className="text-link" onClick={() => openCommunity('pedidos')}>Ver pedidos <ArrowRight size={16} /></button></div>
                {homeLoading ? <p className="empty">Carregando pedidos...</p> : homeFailed ? <div className="empty"><h3>Não foi possível carregar os pedidos</h3><button className="outline-button" onClick={() => setDiscoveryVersion(version => version + 1)}>Tentar novamente</button></div> : openRequests.length ? <div className="cards-grid">{openRequests.slice(0, 3).map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div> : <div className="empty compact-empty"><MessageCircle /><h3>Nenhum pedido aberto por enquanto</h3><p>Quando alguém pedir ajuda, você vai encontrar aqui.</p><button className="outline-button" onClick={() => startRequest()}>Publicar um pedido</button></div>}
              </section>
              <section className="listing-section">
                <div className="section-heading"><div><p className="eyebrow">PERTO DE VOCÊ</p><h2>Comércios e serviços</h2><p>{topListings.length ? 'Destaques avaliados pela comunidade.' : 'Encontre profissionais e negócios locais.'}</p></div><button className="text-link" onClick={() => explore()}>Explorar todos <ArrowRight size={16} /></button></div>
                {homeLoading ? <p className="empty">Carregando negócios e serviços...</p> : homeFailed ? <p className="empty">Não foi possível carregar comércios e serviços.</p> : homeFeatured.length ? <div className="cards-grid">{homeFeatured.slice(0, 4).map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div> : <div className="empty compact-empty"><Store /><h3>Ainda não há negócios publicados</h3><p>Quando comércios e profissionais se cadastrarem, você vai encontrá-los aqui.</p><button className="outline-button" onClick={() => navigate('/publicar')}>Divulgar meu negócio</button></div>}
              </section>
              <section className="listing-section recent-section"><div className="section-heading"><div><p className="eyebrow">PUBLICADO RECENTEMENTE</p><h2>Atividade da comunidade</h2><p>{isDemo ? 'Exemplos fictícios para conhecer a navegação.' : 'Avisos, eventos, oportunidades e novidades locais.'}</p></div><button className="text-link" onClick={() => openCommunity()}>Ver comunidade <ArrowRight size={16} /></button></div>{homeLoading ? <p className="empty">Carregando novidades...</p> : homeFailed ? <p className="empty">Não foi possível carregar as novidades.</p> : recentActivity.length ? <div className="cards-grid">{recentActivity.slice(0, 4).map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div> : <div className="empty"><UsersRound /><h3>A comunidade ainda não publicou novidades</h3><p>Compartilhe um aviso, evento ou oportunidade para movimentar a cidade.</p><button className="primary-button" onClick={() => navigate('/publicar')}>Publicar algo <ArrowRight size={17} /></button></div>}</section>
            </> : <section className="listing-section">
              <div className="section-heading"><div><p className="eyebrow">DESCOBERTA LOCAL</p><h2>{categoryById(category)?.name || 'Explore tudo por perto'}</h2><p>{discoveryLoading && !filtered.length ? 'Buscando...' : `${filtered.length} ${filtered.length === 1 ? 'resultado carregado' : 'resultados carregados'}`}</p></div>{category && <button className="text-link" onClick={() => explore('', query, { preserveScroll: true })}>Limpar filtro <X size={15} /></button>}</div>
              <form className="discovery-filters" onSubmit={event => {
                event.preventDefault();
                explore(category, query, { location: locationFilter, preserveScroll: true });
              }}>
                <label>Categoria
                  <select value={category} onChange={event => setCategory(event.target.value)}>
                    <option value="">Todas as categorias</option>
                    {categories.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
                  </select>
                </label>
                <label>Localidade
                  <input value={locationFilter} maxLength={100} onChange={event => setLocationFilter(event.target.value)} placeholder="Bairro ou comunidade" />
                </label>
                <button className="primary-button" type="submit"><Search size={17} /> Aplicar filtros</button>
                <button className="outline-button" type="button" onClick={clearExplore}>Limpar</button>
                <button className="outline-button filter-share" type="button" onClick={shareDiscovery}><Share2 size={17} /> Compartilhar busca</button>
              </form>
              {category === 'servicos' && <p className="service-discovery-note">Profissionais independentes também podem divulgar serviços. <button onClick={() => navigate('/oferecer-servico')}>Anunciar meu serviço <ArrowRight size={16} /></button></p>}
              {discoveryFailed ? <div className="empty"><Search /><h3>Não foi possível buscar agora</h3><p>Confira sua conexão e tente novamente.</p><button className="outline-button" onClick={() => setDiscoveryVersion(version => version + 1)}>Tentar novamente</button></div> : filtered.length ? <div className="cards-grid">{filtered.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div> : discoveryLoading || loading ? <p className="empty">Carregando publicações da comunidade...</p> : <div className="empty"><Search /><h3>{query ? 'Ainda não encontramos isso por aqui' : 'Ainda não há publicações nesta categoria'}</h3><p>{query ? 'Você pode pedir ajuda à comunidade para encontrar o que precisa.' : 'Compartilhe uma novidade para ajudar a movimentar a cidade.'}</p><button className="primary-button" onClick={() => startRequest(query)}><MessageCircle size={18} /> Publicar um pedido</button><button className="outline-button" onClick={clearExplore}>Limpar busca</button></div>}
              {!isDemo && discoveryHasMore && <button className="outline-button load-more-services" disabled={discoveryLoading} onClick={() => setDiscoveryOffset(offset => offset + 24)}>{discoveryLoading ? 'Carregando...' : 'Ver mais publicações'} <ArrowRight size={17} /></button>}
            </section>}
          </div>
          <aside className={`sidebar ${onHome ? 'home-sidebar' : 'discovery-sidebar'}`}>
            <div className="side-card"><div className="side-heading"><span className="side-icon orange"><Megaphone size={19} /></span><div><h3>Avisos da comunidade</h3><p>{isDemo ? 'Exemplos fictícios' : 'Fique por dentro'}</p></div></div>
              {announcements.slice(0, 3).map(entry => <button className="side-item" key={entry.id} onClick={() => navigate(`/publicacao/${entry.id}`)}><span className="side-dot orange">✦</span><span><strong>{entry.title}</strong><small>{entry.subtitle || 'Aviso da comunidade'}</small></span><ChevronRight size={17} /></button>)}
              {!announcements.length && <p className="side-empty">Nenhum aviso disponível no momento.</p>}
              <button className="side-link" onClick={() => explore('avisos')}>Ver todos os avisos <ArrowRight size={15} /></button>
            </div>
            <div className="side-card"><div className="side-heading"><span className="side-icon green"><CalendarDays size={19} /></span><div><h3>{isDemo ? 'Exemplos de eventos' : 'Próximos eventos'}</h3><p>{isDemo ? 'Não são eventos reais' : 'Para marcar na agenda'}</p></div></div>
              {events.slice(0, 3).map(entry => <button className="side-item" key={entry.id} onClick={() => navigate(`/publicacao/${entry.id}`)}>{entry.image ? <img src={entry.image} alt="" /> : <span className="side-dot green"><CalendarDays size={17} /></span>}<span><strong>{entry.title}</strong><small><MapPin size={12} /> {entry.location || 'Ponto Chique'}</small></span><ChevronRight size={17} /></button>)}
              {!events.length && <p className="side-empty">Nenhum evento disponível no momento.</p>}
              <button className="side-link" onClick={() => explore('eventos')}>Ver agenda completa <ArrowRight size={15} /></button>
            </div>
            <button className="side-help city-link" onClick={() => navigate('/nossa-cidade')}><MapPin size={24} /><span><strong>Conheça nossa cidade</strong><small>Um pouco da história de Ponto Chique <ArrowRight size={15} /></small></span></button>
          </aside>
        </div>
      </>}

      {onCommunity && <section className="page-panel community-feed">
        <p className="eyebrow">VIDA EM COMUNIDADE</p>
        <h1>Comunidade de Ponto Chique</h1>
        <p>Pedidos, avisos, eventos e oportunidades compartilhados por quem vive aqui.</p>
        <form className="feed-search" onSubmit={event => { event.preventDefault(); setDiscoveryOffset(0); }}>
          <Search size={20} aria-hidden="true" />
          <input aria-label="Buscar na comunidade" value={query} onChange={event => { setQuery(event.target.value); setDiscoveryOffset(0); }} placeholder="Buscar publicações da comunidade" />
          <button type="submit" className="primary-button">Buscar</button>
        </form>
        <div className="feed-filters" aria-label="Filtrar publicações da comunidade">
          {[
            ['all', 'Tudo'],
            ['pedidos', 'Pedidos'],
            ['avisos', 'Avisos'],
            ['eventos', 'Eventos'],
            ['empregos', 'Oportunidades'],
            ['promocoes', 'Promoções']
          ].map(([filter, label]) => <button key={filter} className={communityFilter === filter ? 'selected' : ''} onClick={() => { setCommunityFilter(filter); setDiscoveryOffset(0); }}>{label}</button>)}
        </div>
        <div className="section-heading feed-heading"><div><p className="eyebrow">{communityFilter === 'pedidos' ? 'PRECISO DE...' : 'PUBLICAÇÕES RECENTES'}</p><h2>{communityFilter === 'pedidos' ? 'Pedidos em aberto' : 'O que acontece por aqui'}</h2><p>{discoveryLoading && !communityEntries.length ? 'Carregando...' : `${communityEntries.length} ${communityEntries.length === 1 ? 'publicação carregada' : 'publicações carregadas'}`}</p></div><button className="primary-button" onClick={() => startRequest()}><MessageCircle size={18} /> Preciso de...</button></div>
        {isDemo && <p className="example-label">Demonstração: exemplos e respostas ficam somente neste aparelho.</p>}
        {discoveryFailed ? <div className="empty"><h3>Não foi possível carregar a comunidade</h3><p>Tente novamente em alguns instantes.</p><button className="outline-button" onClick={() => setDiscoveryVersion(version => version + 1)}>Tentar novamente</button></div>
          : communityEntries.length ? <div className="cards-grid">{communityEntries.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div>
            : discoveryLoading || loading ? <p className="empty">Carregando publicações...</p>
              : <div className="empty"><UsersRound /><h3>{query ? 'Não encontramos publicações com essa busca' : 'Ainda não há publicações nesta seção'}</h3><p>{query ? 'Se você precisa de algo, pode perguntar diretamente à comunidade.' : 'Uma publicação útil pode aproximar pessoas da cidade.'}</p><button className="primary-button" onClick={() => startRequest(query)}><MessageCircle size={18} /> Publicar um pedido</button><button className="outline-button" onClick={() => startPublication(categories.some(option => option.id === communityFilter) ? communityFilter : 'comunidade', 'anuncio')}>Compartilhar uma novidade</button></div>}
        {!isDemo && discoveryHasMore && <button className="outline-button load-more-services" disabled={discoveryLoading} onClick={() => setDiscoveryOffset(offset => offset + 24)}>{discoveryLoading ? 'Carregando...' : 'Ver mais publicações'} <ArrowRight size={17} /></button>}
      </section>}

      {onRequests && <section className="page-panel request-discovery">
        <button className="back-link" onClick={() => openCommunity()}><ArrowLeft size={18} /> Comunidade</button>
        <p className="eyebrow">PRECISO DE...</p>
        <h1>Pedidos da comunidade</h1>
        <p>Encontre pedidos recentes e responda se puder ajudar. As buscas ficam na sua cidade.</p>
        <form className="request-search-form" onSubmit={event => { event.preventDefault(); applyRequestFilters(); }}>
          <label>Buscar pedidos<input aria-label="Buscar pedidos" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ex.: carona, eletricista, alimentos" /></label>
          <label>Categoria<select value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas as categorias</option>{categories.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
          <label>Bairro ou comunidade<input value={locationFilter} maxLength={100} onChange={event => setLocationFilter(event.target.value)} placeholder="Ex.: Centro" /></label>
          <label>Urgência<select value={urgencyFilter} onChange={event => setUrgencyFilter(event.target.value)}><option value="">Qualquer urgência</option><option value="normal">Sem urgência</option><option value="urgent">Preciso em breve</option></select></label>
          <label>Publicado a partir de<input type="date" value={dateFilter} onChange={event => setDateFilter(event.target.value)} /></label>
          <div className="filter-actions"><button className="primary-button" type="submit"><Search size={17} /> Buscar pedidos</button><button className="outline-button" type="button" onClick={() => { setQuery(''); setCategory(''); setLocationFilter(''); setUrgencyFilter(''); setDateFilter(''); setDiscoveryOffset(0); navigate('/pedidos'); }}>Limpar filtros</button><button className="outline-button" type="button" onClick={shareDiscovery}><Share2 size={17} /> Compartilhar busca</button></div>
        </form>
        <div className="section-heading feed-heading"><div><p className="eyebrow">ATIVIDADE LOCAL</p><h2>{discoveryLoading && !requestListings.length ? 'Buscando pedidos...' : `${requestListings.length} ${requestListings.length === 1 ? 'pedido encontrado' : 'pedidos encontrados'}`}</h2></div><button className="primary-button" onClick={() => startRequest()}><MessageCircle size={18} /> Publicar um pedido</button></div>
        {isDemo && <p className="example-label">Demonstração: exemplos e pedidos ficam somente neste aparelho.</p>}
        {discoveryFailed ? <div className="empty"><h3>Não foi possível carregar os pedidos</h3><p>Confira sua conexão e tente novamente.</p><button className="outline-button" onClick={() => setDiscoveryVersion(version => version + 1)}>Tentar novamente</button></div>
          : requestListings.length ? <div className="cards-grid">{requestListings.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div>
            : discoveryLoading || loading ? <p className="empty">Carregando pedidos...</p>
              : <div className="empty"><MessageCircle /><h3>{query || category || locationFilter || urgencyFilter || dateFilter ? 'Nenhum pedido corresponde a estes filtros' : 'Ainda não há pedidos abertos'}</h3><p>{query || category || locationFilter || urgencyFilter || dateFilter ? 'Tente outra palavra ou remova alguns filtros.' : 'Você pode ser a primeira pessoa a pedir ajuda à comunidade.'}</p><button className="primary-button" onClick={() => startRequest(query)}><MessageCircle size={18} /> Criar um pedido</button><button className="outline-button" onClick={() => { setQuery(''); setCategory(''); setLocationFilter(''); setUrgencyFilter(''); setDateFilter(''); setDiscoveryOffset(0); navigate('/pedidos'); }}>Limpar filtros</button></div>}
        {!isDemo && discoveryHasMore && <button className="outline-button load-more-services" disabled={discoveryLoading} onClick={() => setDiscoveryOffset(offset => offset + 24)}>{discoveryLoading ? 'Carregando...' : 'Ver mais pedidos'} <ArrowRight size={17} /></button>}
      </section>}

      {onServicePublish && <section className="page-panel service-form-panel"><button className="back-link" onClick={() => explore('servicos')}><ArrowLeft size={18} /> Voltar para serviços</button><p className="eyebrow">É GRÁTIS E SIMPLES</p><h1>{isDemo ? 'Teste: anuncie um serviço' : 'Anuncie seu serviço'}</h1><p>{isDemo ? 'Faça um teste. Ele aparece só neste aparelho, sem enviar dados para ninguém.' : 'Conte o que você faz. Seu serviço aparece na hora, mesmo sem nenhuma avaliação.'}</p>
        {needsCpf && cpfGate('publicar')}
        <form className="publication-form" onSubmit={submit}>
          <label>Qual serviço você faz?<input value={form.title} maxLength={100} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Faço consertos elétricos" />{formErrors.title && <small className="field-error">{formErrors.title}</small>}</label>
          <label>Conte um pouco mais<textarea value={form.description} maxLength={2000} onChange={e => setForm({ ...form, description: e.target.value })} rows="4" placeholder="Ex.: Faço instalações e pequenos consertos em casas." />{formErrors.description && <small className="field-error">{formErrors.description}</small>}</label>
          <label>Onde você atende? <span className="optional">(opcional)</span><input value={form.location} maxLength={100} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Ex.: Centro ou zona rural" /></label>
          <div className="contact-option"><label><input type="checkbox" checked={showWhatsApp} onChange={e => setShowWhatsApp(e.target.checked)} /> Quero mostrar meu número de WhatsApp no anúncio</label><p>Seu número ficará público para qualquer pessoa entrar em contato. É opcional.</p>{showWhatsApp && <label>WhatsApp com DDD<input type="tel" autoComplete="tel" value={whatsApp} maxLength={24} onChange={e => setWhatsApp(e.target.value)} placeholder="(38) 99999-1234" />{formErrors.whatsapp && <small className="field-error">{formErrors.whatsapp}</small>}</label>}</div>
          <p className="form-hint"><ShieldCheck size={18} /> {isDemo ? 'Isto é um teste: não use dados pessoais. O anúncio não será enviado.' : 'Por segurança, guardamos sua conta, a data e o endereço de rede informado pelo acesso por 30 dias e apagamos em seguida. O endereço de rede não é público.'}</p>
          {!isDemo && !session && <div className="service-sign-in"><p>Para publicar, primeiro entre com sua conta Google. O texto fica salvo neste aparelho.</p><button type="button" className="outline-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button><small>Por privacidade, o número de WhatsApp não fica salvo no rascunho. Digite-o depois de entrar.</small></div>}
          <button className="primary-button" disabled={saving || needsCpf}>{saving ? 'Publicando...' : isDemo ? 'Criar exemplo neste aparelho' : 'Publicar meu serviço'} <ArrowRight size={17} /></button>
        </form></section>}

      {onPublish && <section className="page-panel publish-hub">
        <p className="eyebrow">PUBLICAR NA COMUNIDADE</p>
        <h1>O que você quer compartilhar?</h1>
        <p>Escolha uma opção para começar. Seu conteúdo ajuda moradores a encontrar o que precisam.</p>
        {isDemo && <p className="example-label">Demonstração: publicações de teste ficam só neste aparelho.</p>}
        <div className="publish-options">
          <button className="publish-option request-option" onClick={() => startRequest()}><span><MessageCircle /></span><strong>Preciso de...</strong><small>Peça ajuda ou procure algo para você.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => navigate('/oferecer-servico')}><span><Wrench /></span><strong>Divulgar meu serviço</strong><small>Apresente seu trabalho como profissional independente.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('comercio')}><span><Store /></span><strong>Comércio local</strong><small>Divulgue um negócio ou atendimento da cidade.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('produtos')}><span><Tag /></span><strong>Produto ou classificado</strong><small>Ofereça produtos, itens usados ou algo que faz.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('produtores')}><span><Sprout /></span><strong>Produto da roça</strong><small>Compartilhe o que você produz na região.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('promocoes', 'anuncio')}><span><Tag /></span><strong>Promoção</strong><small>Conte sobre uma oferta local.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('empregos')}><span><BriefcaseBusiness /></span><strong>Oportunidade de trabalho</strong><small>Divulgue uma vaga ou trabalho temporário.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('classificados')}><span><Tag /></span><strong>Classificado</strong><small>Ofereça um item ou serviço para a comunidade.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('eventos', 'anuncio')}><span><CalendarDays /></span><strong>Evento</strong><small>Convide a cidade para um encontro ou atividade.</small><ArrowRight /></button>
          <button className="publish-option" onClick={() => startPublication('avisos', 'anuncio')}><span><Megaphone /></span><strong>Aviso da comunidade</strong><small>Compartilhe uma informação local importante.</small><ArrowRight /></button>
        </div>
      </section>}

      {onRequestPublish && <section className="page-panel request-form-panel">
        <button className="back-link" onClick={() => openCommunity('pedidos')}><ArrowLeft size={18} /> Voltar à comunidade</button>
        <p className="eyebrow">PRECISO DE...</p>
        <h1>{requestEditingId ? 'Atualize seu pedido' : 'Peça ajuda à comunidade'}</h1>
        <p>Explique o que você procura. Moradores, profissionais e produtores podem responder.</p>
        {isDemo && <p className="example-label">Demonstração: não use dados pessoais. O pedido não será enviado a ninguém.</p>}
        {needsCpf && cpfGate(requestEditingId ? 'atualizar seu pedido' : 'publicar seu pedido')}
        <form className="publication-form request-form" onSubmit={submitRequest}>
          <label>O que você precisa?<input autoFocus value={requestForm.title} maxLength={100} onChange={event => setRequestForm({ ...requestForm, title: event.target.value })} placeholder="Ex.: Preciso de um eletricista" />{requestFormErrors.title && <small className="field-error">{requestFormErrors.title}</small>}</label>
          <label>Conte os detalhes<textarea value={requestForm.description} maxLength={2000} rows="4" onChange={event => setRequestForm({ ...requestForm, description: event.target.value })} placeholder="O que você precisa e quando? Não informe seu endereço residencial exato." />{requestFormErrors.description && <small className="field-error">{requestFormErrors.description}</small>}</label>
          <label>Categoria<select value={requestForm.category} onChange={event => setRequestForm({ ...requestForm, category: event.target.value })}><option value="">Escolha uma categoria</option>{categories.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>{requestFormErrors.category && <small className="field-error">{requestFormErrors.category}</small>}</label>
          <label>Bairro ou comunidade <span className="optional">(opcional)</span><input value={requestForm.location} maxLength={100} onChange={event => setRequestForm({ ...requestForm, location: event.target.value })} placeholder="Ex.: Centro ou zona rural" />{requestFormErrors.location && <small className="field-error">{requestFormErrors.location}</small>}</label>
          <div className="request-form-row">
            <label>Urgência<select value={requestForm.urgency} onChange={event => setRequestForm({ ...requestForm, urgency: event.target.value })}><option value="normal">Sem urgência</option><option value="urgent">Preciso em breve</option></select></label>
            <label>Orçamento <span className="optional">(opcional)</span><input type="number" min="0" step="0.01" value={requestForm.budget} onChange={event => setRequestForm({ ...requestForm, budget: event.target.value })} placeholder="R$" />{requestFormErrors.budget && <small className="field-error">{requestFormErrors.budget}</small>}</label>
          </div>
          <div className="request-form-row">
            <label>Quando você precisa? <span className="optional">(opcional)</span><input type="datetime-local" value={requestForm.preferredAt} onChange={event => setRequestForm({ ...requestForm, preferredAt: event.target.value })} />{requestFormErrors.preferredAt && <small className="field-error">{requestFormErrors.preferredAt}</small>}</label>
            <label>Por quanto tempo deixar o pedido aberto?<select value={requestForm.expirationDays} onChange={event => setRequestForm({ ...requestForm, expirationDays: event.target.value })}><option value="7">7 dias</option><option value="14">14 dias</option><option value="30">30 dias</option><option value="60">60 dias</option><option value="90">90 dias</option></select>{requestFormErrors.expirationDays && <small className="field-error">{requestFormErrors.expirationDays}</small>}</label>
          </div>
          <label>Como prefere receber contato?<select value={requestForm.preferredContact} onChange={event => setRequestForm({ ...requestForm, preferredContact: event.target.value })}><option value="responses">Pelas respostas no pedido</option><option value="whatsapp">Pelo WhatsApp</option></select></label>
          <div className="contact-option request-contact-option">
            <label className="checkbox-label"><input type="checkbox" checked={requestForm.shareWhatsApp} onChange={event => setRequestForm({ ...requestForm, shareWhatsApp: event.target.checked })} /> Autorizo mostrar meu WhatsApp neste pedido</label>
            <p>Seu número será público somente se você autorizar. Você também pode receber respostas sem compartilhar telefone.</p>
            {requestForm.shareWhatsApp && <label>WhatsApp com DDD<input type="tel" autoComplete="tel" value={requestForm.whatsapp} maxLength={24} onChange={event => setRequestForm({ ...requestForm, whatsapp: event.target.value })} placeholder="(38) 99999-1234" />{requestFormErrors.whatsapp && <small className="field-error">{requestFormErrors.whatsapp}</small>}</label>}
            {!requestForm.shareWhatsApp && requestFormErrors.whatsapp && <small className="field-error">{requestFormErrors.whatsapp}</small>}
          </div>
          <p className="form-hint"><ShieldCheck size={18} /> O pedido fica disponível pelo prazo escolhido. Você poderá editar, encerrar ou renovar na página do pedido. Seu WhatsApp não é guardado no rascunho.</p>
          {!isDemo && !session && <div className="service-sign-in"><p>Entre com sua conta Google para publicar e acompanhar seu pedido.</p><button type="button" className="outline-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></div>}
          <button className="primary-button" disabled={requestSaving || needsCpf}>{requestSaving ? requestEditingId ? 'Atualizando...' : 'Publicando pedido...' : isDemo ? requestEditingId ? 'Atualizar exemplo neste aparelho' : 'Salvar pedido de demonstração' : requestEditingId ? 'Salvar alterações' : 'Publicar meu pedido'} <ArrowRight size={17} /></button>
        </form>
      </section>}

      {onGeneralPublish && <section className="page-panel">
        <button className="back-link" onClick={() => navigate('/publicar')}><ArrowLeft size={18} /> Escolher outro tipo</button>
        <p className="eyebrow">COMPARTILHE COM A COMUNIDADE</p>
        <h1>{categoryById(form.category)?.name || 'Nova publicação'}</h1>
        <p>{isDemo ? 'Seu exemplo ficará somente neste aparelho.' : 'Sua publicação aparece para a comunidade assim que você publicar.'}</p>
        {needsCpf && cpfGate('publicar')}
        <form className="publication-form" onSubmit={submit}>
          <label>Tipo de publicação<select value={form.type === 'anuncio' ? 'anuncio' : 'oferta'} onChange={event => setForm({ ...form, type: event.target.value })}><option value="oferta">Oferecer</option><option value="anuncio">Anunciar</option></select></label>
          <label>Categoria<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}><option value="">Selecione uma categoria</option>{categories.filter(option => option.id !== 'servicos').map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>{formErrors.category && <small className="field-error">{formErrors.category}</small>}</label>
          <label>Título<input value={form.title} maxLength={100} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="Dê um título claro à publicação" />{formErrors.title && <small className="field-error">{formErrors.title}</small>}</label>
          <label>Descrição<textarea value={form.description} maxLength={2000} rows="5" onChange={event => setForm({ ...form, description: event.target.value })} placeholder="Compartilhe os detalhes importantes." />{formErrors.description && <small className="field-error">{formErrors.description}</small>}</label>
          <label>Bairro ou comunidade <span className="optional">(opcional)</span><input value={form.location} maxLength={100} onChange={event => setForm({ ...form, location: event.target.value })} placeholder="Ex.: Centro ou zona rural" /></label>
          {['oferta', 'anuncio'].includes(form.type) && form.category && <div className="contact-option">
            <label className="checkbox-label"><input type="checkbox" checked={showWhatsApp} onChange={event => setShowWhatsApp(event.target.checked)} /> Quero mostrar meu WhatsApp nesta publicação</label>
            <p>Seu número ficará público para qualquer pessoa entrar em contato. É opcional.</p>
            {showWhatsApp && <label>WhatsApp com DDD<input type="tel" autoComplete="tel" value={whatsApp} maxLength={24} onChange={event => setWhatsApp(event.target.value)} placeholder="(38) 99999-1234" />{formErrors.whatsapp && <small className="field-error">{formErrors.whatsapp}</small>}</label>}
          </div>}
          <p className="form-hint"><ShieldCheck size={18} /> Não informe seu endereço residencial exato. Seu rascunho fica salvo neste aparelho.</p>
          {!isDemo && !session && <div className="service-sign-in"><p>Entre com sua conta Google para enviar uma publicação.</p><button type="button" className="outline-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></div>}
          <button className="primary-button" disabled={saving || needsCpf}>{saving ? 'Publicando...' : form.category === 'servicos' && form.type === 'oferta' ? 'Continuar para meu serviço' : isDemo ? 'Criar exemplo neste aparelho' : 'Publicar'} <ArrowRight size={17} /></button>
        </form>
      </section>}

      {onProfile && <section className="page-panel profile-page">
        <p className="eyebrow">SEU ESPAÇO NA CIDADE</p>
        <h1>Meu perfil</h1>
        {isDemo ? <>
          <p>Seus testes e itens salvos ficam somente neste aparelho. Eles não são enviados para outras pessoas.</p>
          <div className="profile-actions"><button className="primary-button" onClick={() => navigate('/publicar')}><CirclePlus size={18} /> Publicar</button><button className="outline-button" onClick={() => navigate('/favoritos')}><Heart size={18} /> Meus salvos</button></div>
          <div className="profile-shortcuts"><button onClick={() => navigate('/pedidos')}>Pedidos da comunidade <ArrowRight size={16} /></button><button onClick={() => navigate('/respostas')}>Minhas respostas <ArrowRight size={16} /></button><button onClick={() => navigate('/notificacoes')}>Notificações <ArrowRight size={16} /></button><button onClick={() => navigate('/perfil/configuracoes')}>Configurações <ArrowRight size={16} /></button></div>
          <h2>Meus exemplos</h2>
          {demo.publications.length ? <div className="profile-publications">{demo.publications.map(publication => <button className="profile-publication" key={publication.id} onClick={() => navigate(`/publicacao/${publication.id}`)}><span><strong>{publication.title}</strong><small>{categoryById(publication.category)?.name || 'Publicação'}</small></span><ChevronRight size={18} /></button>)}</div> : <p>Ainda não há publicações de teste.</p>}
          <div className="profile-section-heading"><h2>Minhas respostas</h2><button className="text-link" onClick={() => navigate('/respostas')}>Ver todas <ArrowRight size={16} /></button></div>
          {myResponses.length ? <div className="profile-publications">{myResponses.slice(0, 3).map(response => <button className="profile-publication" key={response.response_id} onClick={() => navigate(`/publicacao/${response.request_id}`)}><span><strong>{response.request_title}</strong><small>Sua resposta · {new Date(response.created_at).toLocaleDateString('pt-BR')}</small></span><ChevronRight size={18} /></button>)}</div> : <p>Ainda não há respostas de demonstração.</p>}
        </> : session ? <>
          <p>Conectado como {session.user.user_metadata?.full_name || session.user.email || 'morador(a)'}.</p>
          <div className="profile-actions"><button className="primary-button" onClick={() => navigate('/publicar')}><CirclePlus size={18} /> Publicar</button><button className="outline-button" onClick={() => navigate('/favoritos')}><Heart size={18} /> Meus salvos</button></div>
          <div className="profile-shortcuts"><button onClick={() => navigate('/pedidos')}>Pedidos da comunidade <ArrowRight size={16} /></button><button onClick={() => navigate('/respostas')}>Minhas respostas <ArrowRight size={16} /></button><button onClick={() => navigate('/notificacoes')}>Notificações {notificationCount > 0 && <span>{notificationCount}</span>} <ArrowRight size={16} /></button><button onClick={() => navigate('/perfil/configuracoes')}>Configurações <ArrowRight size={16} /></button></div>
          <div className="profile-section-heading"><h2>Minhas publicações</h2><span>Até 30 recentes</span></div>
          {myPublicationsLoading ? <p className="empty">Carregando suas publicações...</p> : myPublications.length ? <div className="profile-publications">{myPublications.map(publication => {
            const state = publication.status === 'pending' ? 'Em análise'
              : publication.status === 'active' ? publication.type === 'pedido' ? ({
                open: 'Pedido aberto', in_progress: 'Em andamento', resolved: 'Resolvido', cancelled: 'Encerrado', expired: 'Expirado'
              }[publication.request_status] || 'Publicado') : 'Publicado'
                : publication.status === 'archived' ? 'Arquivado' : 'Indisponível';
            return <button className="profile-publication" key={publication.id} onClick={() => navigate(`/publicacao/${publication.id}`)}>
              <span><strong>{publication.title}</strong><small>{categoryById(publication.category)?.name || 'Publicação'} · {state}</small></span><ChevronRight size={18} />
            </button>;
          })}</div> : <div className="empty"><CirclePlus /><h3>Você ainda não publicou</h3><p>Compartilhe um serviço, oportunidade, anúncio ou pedido com a comunidade.</p><button className="primary-button" onClick={() => navigate('/publicar')}>Criar publicação</button></div>}
          <div className="profile-section-heading"><h2>Minhas respostas</h2><button className="text-link" onClick={() => navigate('/respostas')}>Ver todas <ArrowRight size={16} /></button></div>
          {myResponsesLoading ? <p className="empty">Carregando suas respostas...</p> : myResponses.length ? <div className="profile-publications">{myResponses.slice(0, 3).map(response => <button className="profile-publication" key={response.response_id} onClick={() => navigate(`/publicacao/${response.request_id}`)}><span><strong>{response.request_title}</strong><small>Sua resposta · {new Date(response.created_at).toLocaleDateString('pt-BR')}</small></span><ChevronRight size={18} /></button>)}</div> : <p>Ainda não há respostas enviadas.</p>}
          <button className="outline-button sign-out-button" onClick={async () => { const { error: signOutError } = await supabase.auth.signOut(); if (signOutError) setError('Não foi possível sair da conta.'); }}>Sair da conta</button>
        </> : <>
          <p>Entre para publicar, responder a pedidos e acompanhar o que você compartilhou.</p>
          <button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button>
        </>}
      </section>}
      {onFavorites && <section className="page-panel"><p className="eyebrow">SEU ESPAÇO</p><h1>Meus salvos</h1>{isDemo && <p>Estes exemplos estão salvos apenas neste aparelho.</p>}
        {!isDemo && !session ? <div className="empty"><Heart /><h3>Entre para ver seus salvos</h3><button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></div>
          : favoritesFailed ? <div className="empty"><h3>Não foi possível carregar seus salvos</h3><p>Confira sua conexão e tente novamente.</p><button className="outline-button" onClick={() => setFavoritesVersion(version => version + 1)}>Tentar novamente</button></div>
            : favoritesBusy && !savedEntries.length ? <p className="empty">Carregando seus salvos...</p>
              : savedEntries.length ? <><div className="cards-grid">{savedEntries.map(entry => <ListingCard key={entry.id} entry={entry} navigate={navigate} favorites={savedFavorites} toggleFavorite={toggleFavorite} summaries={ratingSummaries} />)}</div>{!favoritesBusy && unavailableFavorites > 0 && <p className="form-hint">{unavailableFavorites === 1 ? '1 item salvo não está mais disponível. Ele pode ter sido removido ou ter expirado.' : `${unavailableFavorites} itens salvos não estão mais disponíveis. Eles podem ter sido removidos ou ter expirado.`}</p>}</>
                : savedFavorites.length ? <p>Os itens que você salvou não estão mais disponíveis. Eles podem ter sido removidos ou ter expirado.</p>
                  : <p>Você ainda não salvou nada. Toque no coração para guardar algo aqui.</p>}
        <button className="outline-button" onClick={() => explore()}>Procurar coisas <ArrowRight size={17} /></button></section>}
      {onAnswers && <section className="page-panel narrow">
        <button className="back-link" onClick={() => navigate('/perfil')}><ArrowLeft size={18} /> Meu perfil</button>
        <p className="eyebrow">SUA AJUDA NA COMUNIDADE</p><h1>Minhas respostas</h1>
        {isDemo && <p>Respostas de demonstração ficam apenas neste aparelho.</p>}
        {!isDemo && !session ? <div className="empty"><UsersRound /><h3>Entre para ver suas respostas</h3><button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></div>
          : myResponsesLoading ? <p className="empty">Carregando suas respostas...</p>
            : myResponses.length ? <div className="my-response-list">{myResponses.map(response => <article className="my-response" key={response.response_id}>
              <button className="response-request-link" onClick={() => navigate(`/publicacao/${response.request_id}`)}><span><strong>{response.request_title}</strong><small>Respondido em {new Date(response.created_at).toLocaleDateString('pt-BR')} · {response.response_status === 'active' ? 'Ativa' : 'Retirada'}</small></span><ChevronRight size={18} /></button>
              <p>{response.message}</p>
              {response.response_status === 'active' && <button className="outline-button" disabled={responseWithdrawSaving} onClick={() => withdrawRequestResponse(response.response_id)}>{responseWithdrawSaving ? 'Retirando resposta...' : 'Retirar minha resposta'}</button>}
              {isDemo && <small>Exemplo local. Nenhuma pessoa foi avisada.</small>}
            </article>)}</div>
              : <div className="empty"><MessageCircle /><h3>Você ainda não respondeu a nenhum pedido</h3><p>Encontre pedidos e ofereça ajuda quando puder.</p><button className="primary-button" onClick={() => navigate('/pedidos')}>Ver pedidos <ArrowRight size={17} /></button></div>}
      </section>}
      {onProfileSettings && <section className="page-panel narrow settings-page">
        <button className="back-link" onClick={() => navigate('/perfil')}><ArrowLeft size={18} /> Meu perfil</button>
        <p className="eyebrow">CONTA E PRIVACIDADE</p><h1>Configurações</h1>
        {isDemo ? <p>Você está usando a demonstração. Os testes ficam salvos somente neste aparelho.</p>
          : session ? <p>Conta conectada: {session.user.email || 'Conta Google'}.</p>
            : <><p>Entre com sua conta Google para acessar suas publicações, respostas e notificações.</p><button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></>}
        <div className="settings-options">
          <div><Bell size={20} /><span><strong>Notificações</strong><small>Receba avisos quando alguém responder aos seus pedidos ou quando a situação mudar.</small></span><button className="text-link" onClick={() => navigate('/notificacoes')}>Abrir <ArrowRight size={15} /></button></div>
          <div><Heart size={20} /><span><strong>Publicações salvas</strong><small>Consulte serviços, oportunidades e anúncios que guardou.</small></span><button className="text-link" onClick={() => navigate('/favoritos')}>Abrir <ArrowRight size={15} /></button></div>
          <div><ShieldCheck size={20} /><span><strong>Seus dados</strong><small>Seu telefone só fica público quando você autoriza em uma publicação ou resposta.</small></span></div>
          {!isDemo && session && cpfStatus === 'registered' && <div><ShieldCheck size={20} /><span><strong>CPF confirmado</strong><small>Seu CPF não aparece para ninguém. Para corrigi-lo, fale com a administração do Conecta Ponto.</small></span></div>}
        </div>
        {needsCpf && cpfGate('publicar, responder a pedidos ou avaliar')}
        {!isDemo && session && <button className="outline-button sign-out-button" onClick={async () => { const { error: signOutError } = await supabase.auth.signOut(); if (signOutError) setError('Não foi possível sair da conta.'); }}>Sair da conta</button>}
      </section>}
      {onNotifications && <section className="page-panel narrow notification-page">
        <button className="back-link" onClick={() => navigate('/perfil')}><ArrowLeft size={18} /> Meu perfil</button>
        <p className="eyebrow">FIQUE POR DENTRO</p><h1>Notificações</h1>
        {isDemo ? <>
          <p>Estes avisos de demonstração ficam só neste aparelho. Nenhuma mensagem foi enviada a outra pessoa.</p>
          {demo.activity.length ? <><ul className="activity-list">{demo.activity.map((message, index) => <li key={`${index}-${message}`}><Bell size={18} /> {message}</li>)}</ul><button className="outline-button" onClick={() => { if (saveDemo({ ...demo, activity: [] })) setNotice('Avisos de teste apagados deste aparelho.'); }}>Limpar avisos de teste</button></> : <div className="empty"><Bell /><h3>Nenhum aviso de teste por enquanto</h3><p>Crie um exemplo para testar o aplicativo. Nenhuma pessoa será avisada.</p></div>}
        </> : !session ? <div className="empty"><Bell /><h3>Entre para ver suas notificações</h3><button className="primary-button" onClick={signIn}>Entrar com Google <ArrowRight size={17} /></button></div>
          : notificationsLoading ? <p className="empty">Carregando notificações...</p>
            : notifications.length ? <>
              <div className="notification-tools"><p>{notificationCount ? `${notificationCount} não lida${notificationCount === 1 ? '' : 's'}` : 'Tudo em dia'}</p>{notificationCount > 0 && <button className="text-link" onClick={markAllNotificationsRead}>Marcar todas como lidas</button>}</div>
              <div className="notification-list">{notifications.map(notification => <button key={notification.id} className={`notification-item ${notification.read_at ? '' : 'unread'}`} onClick={() => followNotification(notification)}>
                <span className="notification-item-icon"><Bell size={18} /></span><span className="notification-item-content"><strong>{notification.title}</strong><small>{notification.message}</small><time>{new Date(notification.created_at).toLocaleString('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })}</time></span>
                {!notification.read_at && <span className="unread-dot" aria-label="Não lida" />}
              </button>)}</div>
            </> : <div className="empty"><Bell /><h3>Nenhuma notificação ainda</h3><p>Você verá aqui quando receber respostas ou atualizações sobre seus pedidos.</p><button className="outline-button" onClick={() => navigate('/pedidos')}>Ver pedidos da comunidade <ArrowRight size={17} /></button></div>}
      </section>}
      {onCity && <section className="page-panel city-page"><button className="back-link" onClick={() => navigate('/')}><ArrowLeft size={18} /> Voltar ao início</button><p className="eyebrow">NOSSA CIDADE</p><h1>Conheça Ponto Chique</h1><p>Ponto Chique fica no norte de Minas Gerais, na região do São Francisco. É uma cidade com uma história ligada ao rio e à vida na roça.</p><div className="city-facts"><div><strong>3.747 pessoas</strong><span>no Censo de 2022</span></div><div><strong>Minas Gerais</strong><span>estado onde fica a cidade</span></div></div><h2>Um pouco da nossa história</h2><p>Segundo a Prefeitura, moradores de uma antiga comunidade às margens do Rio São Francisco formaram o povoado de Ponto Chique depois de enchentes. O município foi emancipado em 1995.</p><p>A história contada pela Prefeitura também fala de plantações como feijão, milho e mandioca. Os anúncios deste aplicativo são apenas exemplos e não representam produtores reais.</p><h2>Saiba mais nas fontes oficiais</h2><div className="source-links"><a href="https://www.pontochique.mg.gov.br/institucional/historia" target="_blank" rel="noreferrer">História da cidade — Prefeitura <ArrowRight size={17} /></a><a href="https://www.ibge.gov.br/cidades-e-estados/mg/ponto-chique.html" target="_blank" rel="noreferrer">Dados da cidade — IBGE <ArrowRight size={17} /></a><a href="https://www.pontochique.mg.gov.br/" target="_blank" rel="noreferrer">Site da Prefeitura <ArrowRight size={17} /></a></div><p className="source-date">Fontes consultadas em novembro de 2026. Para serviços e avisos atuais, consulte diretamente a Prefeitura.</p></section>}
      {route.startsWith('/publicacao/') && <section className="page-panel detail-panel">
        <button className="back-link" onClick={() => item?.type === 'pedido' ? openCommunity('pedidos') : explore()}><ArrowLeft size={17} /> Voltar para {item?.type === 'pedido' ? 'pedidos' : 'explorar'}</button>
        {loading || detailLoading ? <p>Carregando publicação...</p> : item ? <>
          {isDemo && <p className="example-label">EXEMPLO DE DEMONSTRAÇÃO · NÃO É UMA PUBLICAÇÃO REAL</p>}
          <p className="eyebrow">{item.type === 'pedido' ? 'PRECISO DE...' : categoryById(item.category)?.name}</p>
          <h1>{item.title}</h1>
          {item.status === 'pending' && <p className="pending-publication-note"><ShieldCheck size={18} /> Em análise. Esta publicação só fica visível para você até ser aprovada.</p>}
          {item.image && <img className="detail-image" src={item.image} alt="" />}
          <p className="detail-location"><MapPin size={17} /> {item.location || 'Ponto Chique'}</p>
          <p className="detail-description">{item.description}</p>
          {item.type === 'pedido' && <div className="request-summary">
            <span className={`request-status status-${requestStatus}`}>{{
              open: 'Aberto', in_progress: 'Em andamento', resolved: 'Resolvido', cancelled: 'Encerrado', expired: 'Expirado'
            }[requestStatus] || 'Aberto'}</span>
            <span>{item.request_urgency === 'urgent' ? 'Precisa em breve' : 'Sem urgência'}</span>
            {item.request_budget !== null && item.request_budget !== undefined && <span>Orçamento: {Number(item.request_budget).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
            <span>{item.request_preferred_contact === 'whatsapp' ? 'Prefere WhatsApp' : 'Prefere respostas no pedido'}</span>
            {item.request_preferred_at && <span>Precisa até {new Date(item.request_preferred_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>}
          </div>}
          {isDemo && <div className="example-explanation"><strong>Este é apenas um exemplo.</strong><p>{item.localOnly ? 'Você criou este teste. Ele não foi enviado a ninguém.' : 'Não há uma pessoa, negócio ou evento real por trás deste exemplo.'}</p></div>}
          <div className="detail-actions">
            {requestContactUrl && <a className="primary-button" href={requestContactUrl} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar com quem pediu</a>}
            {!isDemo && item.status !== 'pending' && item.type !== 'pedido' && item.category !== 'servicos' && item.contact_whatsapp && <a className="primary-button" href={createWhatsAppUrl(item.contact_whatsapp, `Olá! Vi sua publicação no Conecta Ponto: ${item.title}. Gostaria de saber mais.`)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Chamar no WhatsApp</a>}
            {isDemo && !item.localOnly && item.type !== 'pedido' && item.category !== 'avisos' && item.category === 'eventos' && <button className="primary-button" onClick={() => toggleInterest(item)}><CalendarDays size={18} /> {demo.interested.includes(item.id) ? 'Retirar interesse' : 'Tenho interesse'}</button>}
            {!isDemo && item.status !== 'pending' && item.type !== 'pedido' && !item.contact_whatsapp && item.category !== 'servicos' && <span className="contact-unavailable">Esta publicação não informou um contato por WhatsApp.</span>}
            {item.status !== 'pending' && <button className="outline-button" onClick={() => toggleFavorite(item.id)}><Heart size={18} fill={savedFavorites.includes(item.id) ? 'currentColor' : 'none'} /> {savedFavorites.includes(item.id) ? 'Salvo' : 'Salvar'}</button>}
            {!isDemo && item.status !== 'pending' && <button className="outline-button" onClick={() => share(item)}><Share2 size={18} /> Compartilhar</button>}
            {!isDemo && item.status !== 'pending' && <button className="outline-button" onClick={() => shareOnWhatsApp(item)}><MessageCircle size={18} /> Compartilhar no WhatsApp</button>}
            {isDemo && !item.localOnly && item.type !== 'pedido' && item.category !== 'avisos' && item.category !== 'eventos' && <button className="outline-button" onClick={() => setNotice('Este exemplo não tem um contato real. Nenhuma mensagem foi enviada.')}>Contato de demonstração</button>}
            {item.localOnly && <button className="outline-button" onClick={() => removeDemoPublication(item)}>Apagar meu exemplo</button>}
          </div>
          {item.type === 'pedido' && <section className="request-responses">
            <div className="section-heading"><div><p className="eyebrow">AJUDA DA COMUNIDADE</p><h2>Respostas ({responseCount})</h2></div></div>
            {isRequestOwner && <div className="request-management">
              <p>Você publicou este pedido. Atualize a situação quando necessário.</p>
              {['open', 'in_progress'].includes(requestStatus) && <button className="outline-button" onClick={() => startEditRequest(item)}>Editar pedido</button>}
              {requestStatus === 'open' && <button className="outline-button" onClick={() => changeRequestStatus(item, 'in_progress')}>Marcar em andamento</button>}
              {requestStatus === 'in_progress' && <button className="outline-button" onClick={() => changeRequestStatus(item, 'open')}>Voltar para aberto</button>}
              {['open', 'in_progress'].includes(requestStatus) && <button className="primary-button" onClick={() => changeRequestStatus(item, 'resolved')}>Marcar como resolvido</button>}
              {['open', 'in_progress'].includes(requestStatus) && <button className="outline-button" onClick={() => changeRequestStatus(item, 'cancelled')}>Encerrar pedido</button>}
              {['resolved', 'cancelled', 'expired'].includes(requestStatus) && <button className="outline-button" onClick={() => renewRequest(item)}>Reabrir por mais 30 dias</button>}
            </div>}
            {responsesLoading ? <p className="empty">Carregando respostas...</p> : requestResponses.length ? <div className="request-response-list">{requestResponses.map(response => {
              const responseContactUrl = createWhatsAppUrl(response.contact_whatsapp, `Olá! Vi sua resposta no pedido “${item.title}” no Conecta Ponto.`);
              return <article className="request-response" key={response.id}>
                <p className="response-author">Morador(a) da comunidade <time>{new Date(response.created_at).toLocaleDateString('pt-BR')}</time></p>
                <p>{response.message}</p>
                {responseContactUrl && <a className="outline-button" href={responseContactUrl} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Chamar quem respondeu</a>}
                {isDemo && <small>Resposta de demonstração, visível apenas neste aparelho.</small>}
              </article>;
            })}</div> : <p className="empty">Ainda não há respostas. Se você puder ajudar, conte como.</p>}
            {hasResponded && !isRequestOwner && <div className="response-submitted">
              <p>Você já respondeu a este pedido. Sua resposta é privada e só pode ser vista por você e por quem publicou.</p>
              {requestResponses.find(response => response.status !== 'withdrawn') && <button className="outline-button" disabled={responseWithdrawSaving} onClick={() => withdrawRequestResponse(requestResponses.find(response => response.status !== 'withdrawn').id)}>{responseWithdrawSaving ? 'Retirando resposta...' : 'Retirar minha resposta'}</button>}
            </div>}
            {['open', 'in_progress'].includes(requestStatus) && !isRequestOwner && !hasResponded && needsCpf && cpfGate('responder a este pedido')}
            {['open', 'in_progress'].includes(requestStatus) && !isRequestOwner && !hasResponded && (isDemo || session) && !needsCpf && <form className="publication-form response-form" onSubmit={submitRequestResponse}>
              <label>Como você pode ajudar?<textarea value={responseMessage} maxLength={1000} rows="3" onChange={event => setResponseMessage(event.target.value)} placeholder="Escreva uma resposta clara e respeitosa." /></label>
              <div className="contact-option">
                <label className="checkbox-label"><input type="checkbox" checked={shareResponseWhatsApp} onChange={event => setShareResponseWhatsApp(event.target.checked)} /> Quero compartilhar meu WhatsApp com quem publicou</label>
                <p>O número só será exibido se você autorizar.</p>
                {shareResponseWhatsApp && <label>WhatsApp com DDD<input type="tel" autoComplete="tel" value={responseWhatsApp} maxLength={24} onChange={event => setResponseWhatsApp(event.target.value)} placeholder="(38) 99999-1234" /></label>}
              </div>
              <button className="primary-button" disabled={responseSaving}>{responseSaving ? 'Enviando resposta...' : isDemo ? 'Salvar resposta de demonstração' : 'Enviar resposta'} <ArrowRight size={17} /></button>
            </form>}
            {['open', 'in_progress'].includes(requestStatus) && !isDemo && !session && <div className="service-sign-in"><p>Entre para responder a este pedido. Cada pessoa pode enviar uma resposta.</p><button className="outline-button" onClick={signIn}>Entrar para responder <ArrowRight size={17} /></button></div>}
          </section>}
          {isRateable(item) && <RatingPanel entry={item} summary={ratingSummaries[item.id]} selected={selectedRating} setSelected={setSelectedRating} ownRating={ownRating} loading={ratingLoading} saving={ratingSaving} session={session} signIn={signIn} submitRating={submitRating} removeRating={removeRating} cpfGate={needsCpf ? cpfGate('avaliar') : null} />}
          {item.localOnly && <p className="form-hint">Este exemplo está apenas neste aparelho. Outras pessoas não podem vê-lo.</p>}
        </> : <><h1>Publicação não encontrada</h1><p>Ela pode ter sido removida, resolvida ou não estar mais disponível.</p></>}
      </section>}
      {!knownRoute && <section className="page-panel"><h1>Página não encontrada</h1><button className="outline-button" onClick={() => navigate('/')}>Voltar ao início</button></section>}

      {showInstall && (installPrompt || /iPhone|iPad|iPod/.test(navigator.userAgent)) && <div className="install-note"><div><strong>Leve o Conecta Ponto com você</strong><p>{installPrompt ? 'Instale o aplicativo para acessar mais rápido.' : 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.'}</p></div>{installPrompt && <button onClick={async () => { await installPrompt.prompt(); setInstallPrompt(null); }}>Instalar</button>}<button aria-label="Dispensar instruções de instalação" onClick={() => { const result = writeLocalValue('install-dismissed', '1'); if (result.error) setError('Não foi possível salvar esta preferência neste aparelho.'); setShowInstall(false); }}><X size={18} /></button></div>}
    </main>
    <footer><span>Conecta Ponto</span> · Nossa cidade. Nossa comunidade. <span>Feito para conectar pessoas. ♡</span></footer>
    <nav className="mobile-nav" aria-label="Navegação principal">
      <button className={onHome ? 'active' : ''} onClick={() => navigate('/')}><House /><span>Início</span></button>
      <button className={onExplore ? 'active' : ''} onClick={() => explore()}><Compass /><span>Explorar</span></button>
      <button className={`mobile-publish ${onPublish || onRequestPublish || onGeneralPublish || onServicePublish ? 'active' : ''}`} onClick={() => navigate('/publicar')}><span><CirclePlus /></span><small>Publicar</small></button>
      <button className={onCommunity || onRequests ? 'active' : ''} onClick={() => openCommunity()}><UsersRound /><span>Comunidade</span></button>
      <button className={onProfile || onProfileSettings || onFavorites || onAnswers || onNotifications ? 'active' : ''} onClick={() => navigate('/perfil')}><span className="mobile-avatar">CP</span><span>Meu perfil</span></button>
    </nav>
  </div>;
}

function RatingSummary({ summary }) {
  if (!summary || summary.status) return <span className="rating-summary">{summary?.status === 'loading' ? 'Carregando avaliações...' : 'Avaliações indisponíveis'}</span>;
  if (!summary?.count) return <span className="rating-summary">Ainda sem avaliações</span>;
  const average = (summary.total / summary.count).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <span className="rating-summary"><Star size={16} fill="currentColor" aria-hidden="true" /><strong>{average}</strong> <span>({summary.count} {summary.count === 1 ? 'avaliação' : 'avaliações'})</span></span>;
}

function RatingPanel({ entry, summary, selected, setSelected, ownRating, loading, saving, session, signIn, submitRating, removeRating, cpfGate }) {
  const contactUrl = createWhatsAppUrl(entry.contact_whatsapp, `Olá! Vi seu serviço no Conecta Ponto: ${entry.title}. Gostaria de saber mais.`);
  return <>{!isDemo && entry.category === 'servicos' && <div className="service-contact">{contactUrl ? <a className="primary-button" href={contactUrl} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar no WhatsApp</a> : <p>A pessoa que anunciou não informou um WhatsApp válido.</p>}</div>}<section className="rating-panel" aria-labelledby="rating-title">
    <h2 id="rating-title">Avaliações</h2>
    <RatingSummary summary={summary} />
    {isDemo && <p>As notas são fictícias. Sua avaliação de teste fica só neste aparelho.</p>}
    {isDemo && entry.localOnly || !isDemo && session && entry.author_id === session.user.id
      ? <p>Você não pode avaliar seu próprio anúncio.</p>
      : !isDemo && !session
        ? <><p>Usou este serviço ou comprou neste comércio? Entre para dar sua nota.</p><button className="outline-button" onClick={signIn}>Entrar para avaliar</button></>
        : cpfGate || <form onSubmit={submitRating}><fieldset disabled={loading || saving}><legend>{ownRating ? 'Sua nota. Para mudar, escolha outra:' : 'Qual é a sua nota?'}</legend><div className="rating-choices">{[1, 2, 3, 4, 5].map(star => <label key={star} className={selected === star ? 'chosen' : ''}><input type="radio" name="stars" value={star} checked={selected === star} onChange={() => setSelected(star)} /><Star size={22} fill={star <= selected ? 'currentColor' : 'none'} aria-hidden="true" /><span>{star}</span><span className="sr-only">{star === 1 ? ' estrela' : ' estrelas'}</span></label>)}</div></fieldset><button className="primary-button" disabled={loading || saving || !selected}>{saving ? 'Salvando...' : ownRating ? 'Atualizar minha nota' : 'Salvar minha nota'}</button>{Boolean(ownRating) && <button type="button" className="outline-button" disabled={saving} onClick={removeRating}>Retirar minha nota</button>}</form>}
    <p className="rating-help">Os destaques levam em conta a nota e quantas pessoas avaliaram. Uma nota sozinha tem menos peso.</p>
  </section></>;
}

function CpfGate({ status, purpose, onRegistered, onRetry }) {
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [saving, setSaving] = useState(false);
  if (status === 'loading' || status === 'unknown') return <div className="cpf-gate"><p>Verificando seu cadastro...</p></div>;
  if (status === 'error') return <div className="cpf-gate"><p>Não foi possível verificar seu cadastro.</p><button type="button" className="outline-button" onClick={onRetry}>Tentar novamente</button></div>;

  async function register(event) {
    event.preventDefault();
    const cpf = normalizeCpf(value);
    if (!cpf) { setFieldError('Confira o CPF: o número digitado não é válido.'); return; }
    setSaving(true);
    setFieldError('');
    const { error: registerError } = await supabase.rpc('register_cpf', { p_cpf: cpf });
    setSaving(false);
    if (!registerError || registerError.code === 'CPF02') { setValue(''); onRegistered(); return; }
    setFieldError(registerError.code === 'CPF03'
      ? 'Este CPF já está cadastrado em outra conta. Se ele é seu, fale com a administração do Conecta Ponto.'
      : registerError.code === '22023'
        ? 'Confira o CPF: o número digitado não é válido.'
        : 'Não foi possível confirmar seu CPF. Tente novamente.');
  }

  return <form className="cpf-gate" onSubmit={register}>
    <p className="eyebrow">CONFIRME SEU CPF</p>
    <h2>Para {purpose}, confirme seu CPF</h2>
    <p>Cada CPF só pode ser usado em uma conta. Isso ajuda a evitar perfis falsos na comunidade.</p>
    <label>CPF<input inputMode="numeric" autoComplete="off" value={value} maxLength={14} onChange={event => { setValue(formatCpfInput(event.target.value)); setFieldError(''); }} placeholder="000.000.000-00" />{fieldError && <small className="field-error">{fieldError}</small>}</label>
    <p className="form-hint"><ShieldCheck size={18} /> Seu CPF não aparece para ninguém. Guardamos só um código gerado a partir dele, para conferir que ele não foi usado em outra conta. Ao confirmar, você declara que o CPF é seu.</p>
    <button className="primary-button" disabled={saving}>{saving ? 'Confirmando...' : 'Confirmar CPF'} <ArrowRight size={17} /></button>
  </form>;
}

function ListingCard({ entry, navigate, favorites, toggleFavorite, summaries }) {
  const category = categoryById(entry.category);
  const Icon = icons[category?.icon] || Store;
  const isRequest = entry.type === 'pedido';
  const requestStatus = entry.request_status || 'open';
  return <article className="listing-card">
    <button className={`card-main ${isRequest ? 'request-card' : ''}`} onClick={() => navigate(`/publicacao/${entry.id}`)} aria-label={`Ver ${isRequest ? 'pedido' : 'publicação'}: ${entry.title}`}>
      <div className="card-image">{entry.image ? <img src={entry.image} alt="" loading="lazy" /> : <span className={`image-placeholder ${category?.color}`}><Icon size={36} /></span>}<span className="card-category">{isRequest ? `Pedido · ${category?.name}` : category?.name}</span></div>
      {isDemo && <span className="card-demo-label">Exemplo fictício</span>}
      <div className="card-body"><h3>{entry.title}</h3><p>{isRequest ? entry.description : entry.subtitle || category?.name}</p>{isRequest && <span className={`request-status status-${requestStatus}`}>{{
        open: 'Aberto', in_progress: 'Em andamento', resolved: 'Resolvido', cancelled: 'Encerrado', expired: 'Expirado'
      }[requestStatus] || 'Aberto'}</span>}{isRequest && entry.request_urgency === 'urgent' && <span className="request-urgency">Precisa em breve</span>}{isRateable(entry) && <RatingSummary summary={summaries[entry.id]} />}<span className="card-location"><MapPin size={14} /> {entry.location || 'Ponto Chique'}</span></div>
    </button>
    <button className="favorite-button" onClick={() => toggleFavorite(entry.id)} aria-label={`${favorites.includes(entry.id) ? 'Remover dos' : 'Adicionar aos'} favoritos`}><Heart size={18} fill={favorites.includes(entry.id) ? 'currentColor' : 'none'} /></button>
  </article>;
}

createRoot(document.getElementById('root')).render(<App />);
