import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock, Flag, MapPin, MessageCircle, Pencil, RefreshCw, Share2, ShieldAlert } from 'lucide-react';
import { api, mode } from '../api.js';
import { RENEW_WINDOW_DAYS, categoryById, daysLeft, expiryText, formatPrice, normalizeWhatsApp, reportReasons, rideDateText, timeAgo } from '../data.js';
import { createPostUrl, createWhatsAppShareUrl, createWhatsAppUrl } from '../sharing.js';
import { CategoryIcon, ContactButton, Empty, RideLine, Tag } from '../ui.jsx';

export default function Post({ id, navigate, user, signIn, needsCpf, cpfGate, onCpfMissing, notify, fail }) {
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [replies, setReplies] = useState([]);
  const [replyCount, setReplyCount] = useState(0);
  const [replied, setReplied] = useState(false);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [shareNumber, setShareNumber] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);

  const own = Boolean(user && post && post.author_id === user.id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    (async () => {
      const { data, error } = await api.getPost(id);
      if (!active) return;
      if (error) { setFailed(true); setLoading(false); return; }
      setPost(data);
      if (data) {
        const isOwn = Boolean(user && data.author_id === user.id);
        const [count, mine, list] = await Promise.all([
          api.replyCount(id),
          user && !isOwn ? api.hasReplied(id) : Promise.resolve({ data: false }),
          user ? api.listReplies(id) : Promise.resolve({ data: [] })
        ]);
        if (!active) return;
        setReplyCount(count.data || 0);
        setReplied(Boolean(mine.data));
        setReplies(list.data || []);
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [id, user?.id, version]);

  if (loading && !post) return <div className="page"><p className="loading">Carregando...</p></div>;
  if (failed) return <div className="page"><Empty title="Não foi possível abrir esta publicação" action={<button className="secondary-button" onClick={() => setVersion(value => value + 1)}>Tentar de novo</button>}>Confira sua internet e tente de novo.</Empty></div>;
  if (!post) return <div className="page"><Empty title="Publicação não encontrada" action={<button className="primary-button" onClick={() => navigate('/')}>Voltar ao mural</button>}>Ela pode ter sido encerrada ou removida.</Empty></div>;

  const left = daysLeft(post.expires_at);
  const expired = left !== null && left <= 0;
  const requestOpen = post.type !== 'pedido' || ['open', 'in_progress'].includes(post.request_status);
  const open = post.status === 'active' && !expired && requestOpen;
  // An author can renew an active post close to leaving the mural, or one that already left.
  // A trip cannot: it leaves the mural when its day ends.
  const renewable = own && post.status === 'active' && !post.ride_date
    && (post.type !== 'pedido' || ['open', 'in_progress', 'expired'].includes(post.request_status))
    && left !== null && left <= RENEW_WINDOW_DAYS;
  const category = categoryById(post.category);
  const photos = post.photos || [];
  const demoContact = () => notify('Isto é um exemplo: nenhuma mensagem foi enviada.');

  function share() {
    if (mode === 'demo') { notify('Exemplos da demonstração não podem ser compartilhados.'); return; }
    const url = createWhatsAppShareUrl(`${post.title} — veja no mural de Ponto Chique: ${createPostUrl(window.location.origin, post.id)}`);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function sendReply(event) {
    event.preventDefault();
    const text = message.trim();
    if (text.length < 10 || text.length > 1000) { setFormError('Escreva sua resposta com 10 a 1.000 letras.'); return; }
    if (shareNumber && !normalizeWhatsApp(whatsapp)) { setFormError('Digite seu WhatsApp com DDD, como (38) 99999-1234.'); return; }
    setFormError('');
    setSaving(true);
    const { error } = await api.replyToPost(post.id, text, shareNumber ? whatsapp : '');
    setSaving(false);
    if (error) {
      if (error.code === 'CPF01') { onCpfMissing(); return; }
      setFormError(error.code === 'RATE1' ? 'Você já respondeu muitas vezes hoje. Tente de novo amanhã.'
        : error.code === '23505' ? 'Você já respondeu a esta publicação.' : 'Não foi possível enviar. A publicação pode ter sido encerrada.');
      return;
    }
    setMessage(''); setWhatsapp(''); setShareNumber(false);
    notify(mode === 'demo' ? 'Resposta de exemplo salva só neste aparelho.' : 'Sua resposta foi enviada. Quem publicou vai ser avisado.');
    setVersion(value => value + 1);
  }

  async function withdraw(replyId) {
    const { error } = await api.withdrawReply(replyId);
    if (error) { fail('Não foi possível retirar sua resposta.'); return; }
    notify('Sua resposta foi retirada.');
    setVersion(value => value + 1);
  }

  async function close() {
    const question = post.type === 'pedido' ? 'Marcar como resolvido? A publicação sai do mural.' : 'Encerrar esta publicação? Ela sai do mural.';
    if (!window.confirm(question)) return;
    const { error } = await api.closePost(post.id);
    if (error) { fail('Não foi possível encerrar a publicação.'); return; }
    notify(post.type === 'pedido' ? 'Que bom que resolveu! A publicação saiu do mural.' : 'Publicação encerrada.');
    setVersion(value => value + 1);
  }

  async function renew() {
    const { error } = await api.renewPost(post.id);
    if (error) { fail('Não foi possível renovar a publicação.'); return; }
    notify('Pronto! Sua publicação fica mais 30 dias no mural.');
    setVersion(value => value + 1);
  }

  const myReply = !own ? replies[0] : null;

  return <div className="page post-page">
    <button className="back-link" onClick={() => window.history.length > 1 ? window.history.back() : navigate('/')}><ArrowLeft size={20} /> Voltar</button>
    <article className="post-detail">
      {photos.length > 0 && <div className={`gallery count-${photos.length}`}>
        {photos.map((path, index) => <a key={path} href={api.photoUrl(path)} target="_blank" rel="noreferrer" aria-label={`Abrir foto ${index + 1} de ${photos.length}`}>
          <img src={api.photoUrl(path)} alt={`Foto ${index + 1} de ${post.title}`} decoding="async" />
        </a>)}
      </div>}
      <div className="post-meta"><Tag post={post} /><span className="post-category"><CategoryIcon id={post.category} size={16} /> {category?.name}</span><span className="post-time">{timeAgo(post.created_at)}{post.edited_at && <> · <span title={`Editada ${timeAgo(post.edited_at)}`}>editada</span></>}</span></div>
      <h1>{post.title}</h1>
      <RideLine post={post} large />
      {post.status === 'pending' ? <p className="closed-note review"><ShieldAlert size={18} /> Em revisão: algumas pessoas denunciaram esta publicação. Ela volta ao mural se a administração aprovar.</p>
        : post.status === 'removed' ? <p className="closed-note review"><ShieldAlert size={18} /> Removida pela administração por não seguir as regras do mural.</p>
          : expired && own && renewable ? <p className="closed-note"><Clock size={18} /> Saiu do mural porque completou 30 dias. Você pode renovar.</p>
            : expired && post.ride_date && post.status === 'active' ? <p className="closed-note"><Clock size={18} /> O dia desta viagem já passou, então ela saiu do mural.</p>
            : !open && <p className="closed-note"><Check size={18} /> Esta publicação foi encerrada e não aparece mais no mural.</p>}
      <div className="post-facts">
        {post.price != null && <strong className="post-price">{formatPrice(post.price)}</strong>}
        <span><MapPin size={16} aria-hidden="true" /> {post.location || 'Ponto Chique'}</span>
      </div>
      <p className="post-body">{post.description}</p>
      <div className="detail-actions">
        {open && !own && post.contact_whatsapp && <ContactButton post={post} onDemoContact={demoContact} large />}
        {open && <button className="secondary-button" onClick={share}><Share2 size={18} /> Enviar para alguém no WhatsApp</button>}
      </div>
    </article>

    {own ? <section className="panel">
      <h2>{replyCount ? `Respostas (${replyCount})` : 'Respostas'}</h2>
      {replies.length ? <ul className="reply-list">{replies.map(reply => {
        const url = createWhatsAppUrl(reply.contact_whatsapp, `Olá! Vi sua resposta à minha publicação “${post.title}” no Conecta Ponto.`);
        return <li key={reply.id}><p>{reply.message}</p><small>{timeAgo(reply.created_at)}</small>{url && <a className="whatsapp-button" href={url} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Chamar no WhatsApp</a>}</li>;
      })}</ul> : <p className="muted">Ninguém respondeu ainda. Você será avisado em “Meus”.</p>}
      {open && post.expires_at && <p className="expiry-line"><Clock size={16} aria-hidden="true" /> {post.ride_date ? `Fica no mural até o fim do dia da viagem (${rideDateText(post.ride_date)})` : expiryText(post.expires_at)}.</p>}
      <div className="owner-actions">
        {renewable && <button className="primary-button" onClick={renew}><RefreshCw size={18} /> Deixar mais 30 dias</button>}
        {open && <button className="secondary-button" onClick={() => navigate(`/p/${encodeURIComponent(post.id)}/editar`)}><Pencil size={18} /> Editar</button>}
        {open && <button className="secondary-button" onClick={close}><Check size={18} /> {post.type === 'pedido' ? 'Já resolvi' : 'Encerrar publicação'}</button>}
      </div>
    </section>
      : open && <section className="panel" id="responder">
        <h2>{post.contact_whatsapp ? 'Ou responda aqui' : 'Responder'}</h2>
        {replyCount > 0 && <p className="muted">{replyCount === 1 ? '1 pessoa já respondeu.' : `${replyCount} pessoas já responderam.`}</p>}
        {!user ? <><p>Entre com sua conta Google para responder.</p><button className="primary-button" onClick={signIn}>Entrar com Google</button></>
          : replied ? <div className="replied">
            <p><Check size={18} /> Você respondeu. Só você e quem publicou veem sua resposta.</p>
            {myReply && <><blockquote>{myReply.message}</blockquote><button className="link-button" onClick={() => withdraw(myReply.id)}>Retirar minha resposta</button></>}
          </div>
            : needsCpf ? cpfGate('responder')
              : <form className="form" onSubmit={sendReply}>
                <label>Sua resposta<textarea rows="3" maxLength={1000} value={message} onChange={event => setMessage(event.target.value)} placeholder={post.type === 'pedido' ? 'Conte como você pode ajudar.' : 'Ex.: Tenho interesse. Ainda está disponível?'} /></label>
                <label className="check"><input type="checkbox" checked={shareNumber} onChange={event => setShareNumber(event.target.checked)} /> Mostrar meu WhatsApp para quem publicou</label>
                {shareNumber && <label>Seu WhatsApp<input type="tel" autoComplete="tel" maxLength={20} value={whatsapp} onChange={event => setWhatsapp(event.target.value)} placeholder="(38) 99999-1234" /></label>}
                {formError && <p className="field-error" role="alert">{formError}</p>}
                <button className="primary-button" disabled={saving}>{saving ? 'Enviando...' : 'Enviar resposta'}</button>
                <p className="hint">Só quem publicou vê sua resposta.</p>
              </form>}
      </section>}

    {open && !own && (reporting
      ? <ReportForm post={post} user={user} navigate={navigate} signIn={signIn} needsCpf={needsCpf} cpfGate={cpfGate} onCpfMissing={onCpfMissing}
        onDone={() => { setReporting(false); notify('Obrigado por avisar. A administração vai olhar esta publicação.'); }}
        onCancel={() => setReporting(false)} fail={fail} />
      : <button className="report-link" onClick={() => setReporting(true)}><Flag size={16} /> Algo errado? Denunciar publicação</button>)}
  </div>;
}

function ReportForm({ post, user, navigate, signIn, needsCpf, cpfGate, onCpfMissing, onDone, onCancel, fail }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!reason) { setError('Escolha o motivo.'); return; }
    if (reason === 'outro' && note.trim().length < 5) { setError('Conte em poucas palavras o que aconteceu.'); return; }
    setSaving(true);
    const { error: reportError } = await api.reportPost(post.id, reason, note);
    setSaving(false);
    if (reportError) {
      if (reportError.code === 'CPF01') { onCpfMissing(); return; }
      fail(reportError.code === 'RATE1' ? 'Você já fez muitas denúncias hoje. Tente de novo amanhã.' : 'Não foi possível enviar a denúncia. Tente de novo.');
      return;
    }
    onDone();
  }

  return <section className="panel report-panel">
    <h2>Denunciar publicação</h2>
    {!user ? <><p>Entre com sua conta Google para denunciar.</p><button className="primary-button" onClick={signIn}>Entrar com Google</button></>
      : needsCpf ? cpfGate('denunciar')
        : <form className="form" onSubmit={submit}>
          <fieldset className="reasons">
            <legend>Qual o problema?</legend>
            {reportReasons.map(option => <label key={option.id} className={`reason ${reason === option.id ? 'selected' : ''}`}>
              <input type="radio" name="reason" value={option.id} checked={reason === option.id} onChange={() => { setReason(option.id); setError(''); }} />
              <span><strong>{option.label}</strong><small>{option.help}</small></span>
            </label>)}
          </fieldset>
          <label>Quer contar mais? <span className="optional">{reason === 'outro' ? '' : '(opcional)'}</span><textarea rows="2" maxLength={300} value={note} onChange={event => setNote(event.target.value)} placeholder="Ex.: pediu Pix adiantado e não entregou." /></label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <p className="hint">Quem publicou não fica sabendo quem denunciou. Com três denúncias de pessoas diferentes, a publicação sai do mural até a administração revisar. <button type="button" className="inline-link" onClick={() => navigate('/regras')}>Ver as regras do mural</button></p>
          <button className="primary-button" disabled={saving}>{saving ? 'Enviando...' : 'Enviar denúncia'}</button>
          <button type="button" className="link-button" onClick={onCancel}>Cancelar</button>
        </form>}
  </section>;
}
