import React, { useEffect, useState } from 'react';
import { Bell, ChevronRight, Gavel, LogOut, MapPin, ShieldCheck, Store } from 'lucide-react';
import { businessStatus } from '../business.js';
import { api, mode } from '../api.js';
import { RENEW_WINDOW_DAYS, daysLeft, rideDateText, timeAgo } from '../data.js';
import { Empty, Tag } from '../ui.jsx';

function postState(post) {
  if (post.status === 'pending') return 'Em revisão';
  if (post.status === 'removed') return 'Removida pela administração';
  if (post.status !== 'active') return 'Encerrada';
  if (post.type === 'pedido' && !['open', 'in_progress', 'expired'].includes(post.request_status)) return 'Encerrada';
  const left = daysLeft(post.expires_at);
  if (post.ride_date) return left !== null && left <= 0 ? 'A viagem já passou' : `No mural até a viagem (${rideDateText(post.ride_date)})`;
  if (left !== null && left <= 0) return 'Saiu do mural · toque para renovar';
  if (left !== null && left <= RENEW_WINDOW_DAYS) return left === 1 ? 'Sai amanhã · toque para renovar' : `Sai em ${left} dias · toque para renovar`;
  return 'No mural';
}

export default function Mine({ navigate, user, signIn, signOut, cpfStatus, cpfGate, refreshUnread, fail, isModerator }) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [posts, setPosts] = useState([]);
  const [replies, setReplies] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    setFailed(false);
    Promise.all([api.listNotifications(), api.listMyPosts(user), api.listMyReplies(), api.listMyBusinesses(user)]).then(([notes, mine, answered, shops]) => {
      if (!active) return;
      if (notes.error || mine.error || answered.error) setFailed(true);
      else {
        setNotifications(notes.data || []);
        setPosts(mine.data || []);
        setReplies((answered.data || []).filter(reply => reply.response_status === 'active'));
        // A failure here only hides the section: the businesses table may not exist yet.
        setBusinesses(shops.error ? [] : shops.data || []);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id, version]);

  if (!user) return <div className="page">
    <h1>Meus</h1>
    <Empty title="Entre para ver suas coisas" action={<button className="primary-button" onClick={signIn}>Entrar com Google</button>}>
      Aqui ficam suas publicações e as respostas que você recebeu.
    </Empty>
    <p className="hint centered">Ao entrar, você aceita os <button className="inline-link" onClick={() => navigate('/termos')}>termos de uso</button> e a <button className="inline-link" onClick={() => navigate('/privacidade')}>política de privacidade</button>.</p>
  </div>;

  async function openNotification(note) {
    if (!note.read_at) {
      await api.markRead(note.id);
      refreshUnread();
    }
    navigate(note.notification_type === 'moderation_needed' ? '/moderar'
      : note.notification_type.startsWith('business_') ? '/mapa'
        : note.entity_id ? `/p/${note.entity_id}` : '/');
  }

  async function markAll() {
    const { error } = await api.markAllRead();
    if (error) { fail('Não foi possível marcar como lidas.'); return; }
    refreshUnread();
    setVersion(value => value + 1);
  }

  const unread = notifications.filter(note => !note.read_at).length;

  return <div className="page mine">
    <h1>Meus</h1>
    {loading ? <p className="loading">Carregando...</p>
      : failed ? <Empty title="Não foi possível carregar" action={<button className="secondary-button" onClick={() => setVersion(value => value + 1)}>Tentar de novo</button>}>Confira sua internet e tente de novo.</Empty>
        : <>
          {mode !== 'demo' && <section className="panel">
            <div className="panel-heading"><h2>Respostas para você</h2>{unread > 0 && <button className="link-button" onClick={markAll}>Marcar todas como lidas</button>}</div>
            {notifications.length ? <ul className="row-list">{notifications.map(note => <li key={note.id}>
              <button className={`row ${note.read_at ? '' : 'unread'}`} onClick={() => openNotification(note)}>
                <Bell size={20} aria-hidden="true" /><span><strong>{note.title}</strong><small>{note.message} · {timeAgo(note.created_at)}</small></span><ChevronRight size={20} aria-hidden="true" />
              </button>
            </li>)}</ul> : <p className="muted">Quando alguém responder às suas publicações, aparece aqui.</p>}
          </section>}

          <section className="panel">
            <div className="panel-heading"><h2>Minhas publicações</h2><button className="link-button" onClick={() => navigate('/publicar')}>Publicar</button></div>
            {posts.length ? <ul className="row-list">{posts.map(post => <li key={post.id}>
              <button className="row" onClick={() => navigate(`/p/${encodeURIComponent(post.id)}`)}>
                <Tag post={post} /><span><strong>{post.title}</strong><small>{postState(post)} · {timeAgo(post.created_at)}</small></span><ChevronRight size={20} aria-hidden="true" />
              </button>
            </li>)}</ul> : <p className="muted">Você ainda não publicou nada.</p>}
          </section>

          <section className="panel">
            <h2>Minhas respostas</h2>
            {replies.length ? <ul className="row-list">{replies.map(reply => <li key={reply.response_id}>
              <button className="row" onClick={() => navigate(`/p/${encodeURIComponent(reply.request_id)}`)}>
                <span><strong>{reply.request_title}</strong><small>“{reply.message}” · {timeAgo(reply.created_at)}</small></span><ChevronRight size={20} aria-hidden="true" />
              </button>
            </li>)}</ul> : <p className="muted">Você ainda não respondeu a ninguém.</p>}
          </section>

          <section className="panel">
            <div className="panel-heading"><h2>Meus comércios</h2><button className="link-button" onClick={() => navigate('/mapa/cadastrar')}>Cadastrar</button></div>
            {businesses.length ? <ul className="row-list">{businesses.map(business => <li key={business.id}>
              <button className="row" onClick={() => navigate(`/mapa/cadastrar/${encodeURIComponent(business.id)}`)}>
                <Store size={20} aria-hidden="true" /><span><strong>{business.name}</strong><small>{businessStatus[business.status]}{business.status === 'rejected' && business.review_note ? ` · ${business.review_note}` : ''}</small></span><ChevronRight size={20} aria-hidden="true" />
              </button>
            </li>)}</ul> : <p className="muted">Tem um comércio? Coloque no mapa da cidade.</p>}
          </section>
        </>}

    <section className="panel">
      <h2>Minha conta</h2>
      <p>{user.name || user.email || 'Conta conectada'}{mode === 'demo' && ' · tudo aqui fica só neste aparelho'}</p>
      {cpfStatus === 'registered'
        ? <p className="ok-line"><ShieldCheck size={18} aria-hidden="true" /> CPF confirmado. Para corrigir, fale com a administração do Conecta Ponto.</p>
        : cpfGate('publicar e responder')}
      <div className="account-links">
        {isModerator && <button className="link-button" onClick={() => navigate('/moderar')}><Gavel size={16} /> Revisar denúncias</button>}
        <button className="link-button" onClick={() => navigate('/nossa-cidade')}><MapPin size={16} /> Conheça Ponto Chique</button>
        {mode === 'live' && <button className="link-button" onClick={signOut}><LogOut size={16} /> Sair da conta</button>}
      </div>
    </section>
  </div>;
}
