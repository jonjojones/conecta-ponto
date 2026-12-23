import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Navigation, Plus, Search, X } from 'lucide-react';
import { api } from '../api.js';
import { categories, greeting, seasonalNote } from '../data.js';
import Sketch from '../Sketch.jsx';
import { readLocalValue, writeLocalValue } from '../storage.js';
import { CategoryIcon, Empty, PostCard } from '../ui.jsx';

const PAGE = 20;

export default function Mural({ navigate, query, setQuery, category, setCategory, notify }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState(query);
  const [showIntro, setShowIntro] = useState(() => readLocalValue('mural-intro-dismissed').value !== '1');
  // In Caronas: where people are travelling to now, and the one picked (if any).
  const [destinations, setDestinations] = useState([]);
  const [destination, setDestination] = useState('');
  const request = useRef(0);

  useEffect(() => {
    setDestination('');
    if (category !== 'caronas') { setDestinations([]); return undefined; }
    let current = true;
    api.rideDestinations().then(({ data, error }) => { if (current && !error) setDestinations(data || []); });
    return () => { current = false; };
  }, [category, version]);

  // Wait until the person stops typing before searching.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function load(offset) {
    const current = ++request.current;
    setLoading(true);
    setFailed(false);
    const rideDestination = category === 'caronas' ? destination : '';
    const { data, error } = await api.listPosts({ category, search, rideDestination, offset, limit: PAGE });
    if (current !== request.current) return;
    setLoading(false);
    if (error) { setFailed(true); return; }
    setPosts(previous => offset === 0 ? data : [...previous, ...data.filter(post => !previous.some(existing => existing.id === post.id))]);
    setHasMore(data.length === PAGE);
  }

  useEffect(() => { load(0); }, [category, search, destination, version]);

  function dismissIntro() {
    writeLocalValue('mural-intro-dismissed', '1');
    setShowIntro(false);
  }

  const filtered = Boolean(category || search.trim() || destination);
  // While searching, the drawing and the welcome box step aside so the results are the first
  // thing under the search bar, even on a small phone.
  const searching = Boolean(query.trim());
  const wasSearching = useRef(searching);
  useEffect(() => {
    if (searching && !wasSearching.current) window.scrollTo(0, 0);
    wasSearching.current = searching;
  }, [searching]);
  const season = seasonalNote();
  const demoContact = () => notify('Isto é um exemplo: nenhuma mensagem foi enviada.');

  return <div className="mural">
    {!searching && <section className="hero">
      <Sketch />
      <div className="hero-text">
        <p className="hero-greeting">{greeting()}, Ponto Chique!</p>
        <h1>O mural da cidade</h1>
        <p className="hero-tagline">Da praça à beira do São Francisco: o que a gente precisa, vende e avisa.</p>
        {season && <p className="season">{season}</p>}
      </div>
    </section>}

    {showIntro && !searching && <section className="intro">
      <button className="intro-close" onClick={dismissIntro} aria-label="Fechar"><X size={20} /></button>
      <p>Precisa de algo ou tem algo para oferecer? Publique aqui. Quem puder ajudar chama você no WhatsApp ou responde aqui mesmo.</p>
      <button className="primary-button" onClick={() => navigate('/publicar')}><Plus size={20} /> Publicar agora</button>
    </section>}

    <nav className="chips" aria-label="Categorias">
      <button className={!category ? 'chip selected' : 'chip'} onClick={() => setCategory('')}>Tudo</button>
      {categories.map(option => <button key={option.id} className={category === option.id ? 'chip selected' : 'chip'} onClick={() => setCategory(option.id)}>
        <CategoryIcon id={option.id} size={18} /> {option.name}
      </button>)}
    </nav>

    {category === 'caronas' && destinations.length > 0 && <nav className="chips destination-chips" aria-label="Destinos">
      <button className={!destination ? 'chip selected' : 'chip'} onClick={() => setDestination('')}>Todos os destinos</button>
      {destinations.map(option => <button key={option.destination} className={destination === option.destination ? 'chip selected' : 'chip'} onClick={() => setDestination(option.destination)} aria-label={`${option.destination}: ${option.rides} ${option.rides === 1 ? 'viagem' : 'viagens'}`}>
        <Navigation size={15} aria-hidden="true" /> {option.destination} <span className="chip-count">{option.rides}</span>
      </button>)}
    </nav>}
    {category === 'caronas' && !search.trim() && <p className="ride-note">As próximas viagens aparecem primeiro.</p>}

    {search.trim() && <p className="search-summary"><Search size={16} aria-hidden="true" /> Resultados para “{search.trim()}” <button className="link-button" onClick={() => setQuery('')}>Limpar</button></p>}

    {failed ? <Empty title="Não foi possível carregar o mural" action={<button className="secondary-button" onClick={() => setVersion(value => value + 1)}>Tentar de novo</button>}>
      Confira sua internet e tente de novo.
    </Empty>
      : !posts.length && loading ? <p className="loading">Carregando o mural...</p>
        : !posts.length ? <Empty icon={<MessageCircle size={32} />} title={filtered ? 'Nada encontrado' : 'O mural ainda está vazio'}
          action={<><button className="primary-button" onClick={() => navigate('/publicar')}><Plus size={20} /> Publicar</button>{filtered && <button className="secondary-button" onClick={() => { setQuery(''); setCategory(''); }}>Ver tudo</button>}</>}>
          {destination ? `Ninguém anunciou viagem para ${destination} ainda. Peça uma carona: alguém pode estar indo.` : filtered ? 'Publique o que você procura: alguém da cidade pode ajudar.' : 'Seja a primeira pessoa a publicar algo.'}
        </Empty>
          : <div className="feed">
            {posts.map(post => <PostCard key={post.id} post={post} navigate={navigate} onDemoContact={demoContact} />)}
            {hasMore && <button className="secondary-button load-more" disabled={loading} onClick={() => load(posts.length)}>{loading ? 'Carregando...' : 'Ver mais'}</button>}
          </div>}
  </div>;
}
