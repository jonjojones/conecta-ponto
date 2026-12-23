import React, { useState } from 'react';
import { ArrowRight, BriefcaseBusiness, CalendarDays, Camera, CarFront, HandHeart, MapPin, Megaphone, MessageCircle, Navigation, ShieldCheck, ShoppingBasket, Users, Wrench } from 'lucide-react';
import { api, isDemoContact } from './api.js';
import { MAX_RIDE_SEATS, RIDE_DAYS_AHEAD, addDays, categoryById, formatCpfInput, formatPrice, localDateString, normalizeCpf, postTag, rideDestinationSuggestions, rideSummary, timeAgo } from './data.js';
import { createWhatsAppUrl } from './sharing.js';

const icons = { ShoppingBasket, Wrench, BriefcaseBusiness, CarFront, HandHeart, Megaphone };

export function CategoryIcon({ id, size = 20 }) {
  const Icon = icons[categoryById(id)?.icon] || Megaphone;
  return <Icon size={size} aria-hidden="true" />;
}

export function Tag({ post }) {
  const tag = postTag(post);
  return <span className={`tag tag-${tag === 'Preciso' ? 'need' : tag === 'Aviso' ? 'notice' : tag === 'Doação' ? 'donation' : 'offer'}`}>{tag}</span>;
}

export function whatsAppMessage(post) {
  return post.type === 'pedido'
    ? `Olá! Vi no Conecta Ponto que você precisa de: ${post.title}. Posso ajudar.`
    : `Olá! Vi no Conecta Ponto: ${post.title}. Ainda está disponível?`;
}

// The main way to answer a post: WhatsApp when the author shared a number, otherwise a reply.
export function ContactButton({ post, onDemoContact, onReply, large = false }) {
  const className = `whatsapp-button ${large ? 'large' : ''}`;
  if (isDemoContact(post.contact_whatsapp)) {
    return <button type="button" className={className} onClick={onDemoContact}><MessageCircle size={20} /> Chamar no WhatsApp</button>;
  }
  const url = createWhatsAppUrl(post.contact_whatsapp, whatsAppMessage(post));
  if (url) return <a className={className} href={url} target="_blank" rel="noreferrer"><MessageCircle size={20} /> Chamar no WhatsApp</a>;
  return <button type="button" className={`reply-button ${large ? 'large' : ''}`} onClick={onReply}><MessageCircle size={20} /> Responder aqui</button>;
}

// Where a trip goes, on which day and how many: shown on cards and on the post page.
export function RideLine({ post, large = false }) {
  const [destination, date, seats] = rideSummary(post);
  if (!destination) return null;
  return <p className={`ride-line${large ? ' large' : ''}`}>
    <span><Navigation size={large ? 18 : 15} aria-hidden="true" /> <strong>{destination}</strong></span>
    {date && <span><CalendarDays size={large ? 18 : 15} aria-hidden="true" /> {date}</span>}
    {seats && <span><Users size={large ? 18 : 15} aria-hidden="true" /> {seats}</span>}
  </p>;
}

// The trip part of the publish and edit forms, for carona offers and requests.
export function RideFields({ form, errors, update, idPrefix }) {
  const today = localDateString();
  const offering = form.kind === 'ofereco';
  return <fieldset className="ride-fields">
    <legend>A viagem</legend>
    <label>Para onde?<input value={form.rideDestination} maxLength={60} onChange={event => update({ rideDestination: event.target.value })} placeholder="Ex.: Pirapora, Montes Claros" list={`${idPrefix}-destinos`} autoComplete="off" />
      <datalist id={`${idPrefix}-destinos`}>{rideDestinationSuggestions.map(place => <option key={place} value={place} />)}</datalist>
      {errors.rideDestination && <small className="field-error">{errors.rideDestination}</small>}</label>
    <div className="ride-row">
      <label>Quando?<input type="date" value={form.rideDate} min={today} max={addDays(today, RIDE_DAYS_AHEAD)} onChange={event => update({ rideDate: event.target.value })} />
        {errors.rideDate && <small className="field-error">{errors.rideDate}</small>}</label>
      <label>{offering ? 'Vagas' : <>Quantas pessoas? <span className="optional">(opcional)</span></>}<select value={form.rideSeats} onChange={event => update({ rideSeats: event.target.value })}>
        <option value="">{offering ? 'Escolha' : '—'}</option>
        {Array.from({ length: MAX_RIDE_SEATS }, (_, index) => String(index + 1)).map(count => <option key={count} value={count}>{count}</option>)}
      </select>
        {errors.rideSeats && <small className="field-error">{errors.rideSeats}</small>}</label>
    </div>
    <small className="hint">A publicação sai do mural sozinha quando o dia da viagem acaba.</small>
  </fieldset>;
}

export function PostCard({ post, navigate, onDemoContact }) {
  const category = categoryById(post.category);
  const open = () => navigate(`/p/${encodeURIComponent(post.id)}`);
  const photos = post.photos || [];
  return <article className={`post-card kind-${post.type}`}>
    {photos.length > 0 && <button className="post-photo" onClick={open} aria-label={`Ver fotos de ${post.title}`}>
      <img src={api.photoUrl(photos[0])} alt="" loading="lazy" decoding="async" />
      {photos.length > 1 && <span className="photo-count"><Camera size={14} aria-hidden="true" /> {photos.length}</span>}
    </button>}
    <div className="post-meta">
      <Tag post={post} />
      <span className="post-category"><CategoryIcon id={post.category} size={16} /> {category?.name}</span>
      <span className="post-time">{timeAgo(post.created_at)}</span>
    </div>
    <h2><button className="post-title" onClick={open}>{post.title}</button></h2>
    <RideLine post={post} />
    <p className="post-description">{post.description}</p>
    <div className="post-facts">
      {post.price != null && <strong className="post-price">{formatPrice(post.price)}</strong>}
      <span><MapPin size={15} aria-hidden="true" /> {post.location || 'Ponto Chique'}</span>
    </div>
    <div className="post-actions">
      <ContactButton post={post} onDemoContact={onDemoContact} onReply={open} />
      <button className="link-button" onClick={open}>Ver detalhes <ArrowRight size={16} /></button>
    </div>
  </article>;
}

export function Empty({ icon, title, children, action }) {
  return <div className="empty">{icon}<h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}

// Asked once per account, the first time someone publishes or replies.
export function CpfGate({ status, purpose, onRegistered, onRetry, navigate }) {
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [saving, setSaving] = useState(false);
  if (status === 'loading' || status === 'unknown') return <div className="cpf-gate"><p>Verificando seu cadastro...</p></div>;
  if (status === 'error') return <div className="cpf-gate"><p>Não foi possível verificar seu cadastro.</p><button type="button" className="secondary-button" onClick={onRetry}>Tentar de novo</button></div>;

  async function register(event) {
    event.preventDefault();
    const cpf = normalizeCpf(value);
    if (!cpf) { setFieldError('Confira o CPF: o número digitado não é válido.'); return; }
    setSaving(true);
    setFieldError('');
    const { error } = await api.registerCpf(cpf);
    setSaving(false);
    if (!error || error.code === 'CPF02') { setValue(''); onRegistered(); return; }
    setFieldError(error.code === 'RATE1'
      ? 'Muitas tentativas hoje. Por segurança, tente de novo amanhã.'
      : error.code === 'CPF03'
      ? 'Este CPF já está cadastrado em outra conta. Se ele é seu, fale com a administração do Conecta Ponto.'
      : error.code === '22023'
        ? 'Confira o CPF: o número digitado não é válido.'
        : 'Não foi possível confirmar seu CPF. Tente de novo.');
  }

  return <form className="cpf-gate" onSubmit={register}>
    <h2>Para {purpose}, confirme seu CPF</h2>
    <p>É só uma vez. Cada CPF pode ter uma conta só, e isso evita perfis falsos.</p>
    <label>CPF<input inputMode="numeric" autoComplete="off" value={value} maxLength={14} onChange={event => { setValue(formatCpfInput(event.target.value)); setFieldError(''); }} placeholder="000.000.000-00" />{fieldError && <small className="field-error">{fieldError}</small>}</label>
    <p className="hint with-icon"><ShieldCheck size={18} aria-hidden="true" /><span>Ninguém vê seu CPF. Guardamos só um código feito a partir dele, para conferir que não foi usado em outra conta. Ao confirmar, você declara que o CPF é seu. {navigate && <button type="button" className="inline-link" onClick={() => navigate('/privacidade')}>Como usamos seus dados</button>}</span></p>
    <button className="primary-button" disabled={saving}>{saving ? 'Confirmando...' : 'Confirmar CPF'} <ArrowRight size={18} /></button>
  </form>;
}
