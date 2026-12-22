import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Empty } from '../ui.jsx';
import { api, mode } from '../api.js';
import { businessKinds, businessToForm, emptyBusiness, validateBusiness } from '../business.js';
import SketchMap from '../SketchMap.jsx';

// /mapa/cadastrar and /mapa/cadastrar/<id>: an owner puts their business on the map, or edits it.
// Everything goes to a moderator before it appears.
export default function BusinessForm({ id, navigate, user, signIn, needsCpf, cpfGate, onCpfMissing, notify, fail }) {
  const [form, setForm] = useState(emptyBusiness);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));
  const [missing, setMissing] = useState(false);
  const [focus, setFocus] = useState(null);

  useEffect(() => {
    if (!id || !user) { setLoading(false); return; }
    let active = true;
    api.getMyBusiness(id, user).then(({ data, error }) => {
      if (!active) return;
      if (error || !data || data.status === 'removed') setMissing(true);
      else { setForm(businessToForm(data)); setFocus({ lat: data.lat, lon: data.lon }); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [id, user]);

  const update = changes => {
    setForm(previous => ({ ...previous, ...changes }));
    // A corrected field drops its error; the rest stay until the next try.
    setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !(key in changes) && !(key === 'spot' && 'lat' in changes))));
  };

  async function submit(event) {
    event.preventDefault();
    const found = validateBusiness(form);
    setErrors(found);
    if (Object.keys(found).length) {
      document.querySelector('.form .field-error')?.closest('label, .spot-field')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSaving(true);
    const { error } = await api.saveBusiness(form, id || null);
    setSaving(false);
    if (error) {
      if (error.code === 'CPF01') { onCpfMissing(); return; }
      fail(error.code === 'RATE1'
        ? 'Cada conta pode ter até 3 comércios no mapa e mandar até 3 por dia.'
        : 'Não foi possível enviar. Confira sua internet e tente de novo.');
      return;
    }
    notify(mode === 'demo'
      ? 'Enviado. Na demonstração, você mesmo aprova em Revisar denúncias.'
      : 'Enviado! A administração confere e o comércio aparece no mapa. Você é avisado em “Meus”.');
    navigate('/meus');
  }

  async function remove() {
    if (!window.confirm(`Tirar “${form.name}” do mapa? Para voltar, será preciso cadastrar de novo.`)) return;
    const { error } = await api.removeMyBusiness(id);
    if (error) { fail('Não foi possível tirar do mapa.'); return; }
    notify('Comércio tirado do mapa.');
    navigate('/meus');
  }

  const back = <button className="back-link" onClick={() => navigate(id ? '/meus' : '/mapa')}><ArrowLeft size={20} /> Voltar</button>;
  if (!user) return <div className="page">{back}<h1>Colocar meu comércio no mapa</h1>
    <Empty title="Entre para continuar" action={<button className="primary-button" onClick={signIn}>Entrar com Google</button>}>Para cadastrar um comércio, entre com sua conta Google e confirme seu CPF.</Empty></div>;
  if (loading) return <div className="page">{back}<p className="loading">Carregando...</p></div>;
  if (missing) return <div className="page">{back}<h1>Comércio não encontrado</h1><p>Ele pode ter sido tirado do mapa.</p></div>;

  return <div className="page business-form">
    {back}
    <h1>{id ? 'Editar comércio' : 'Colocar meu comércio no mapa'}</h1>
    <p className="muted">A administração confere antes de aparecer no mapa{id ? ': depois de editar, ele sai do mapa até ser conferido de novo' : ''}.</p>
    {user && needsCpf && cpfGate('cadastrar um comércio')}
    <form className="form" onSubmit={submit} noValidate>
      <label>Nome do comércio<input value={form.name} maxLength={80} onChange={event => update({ name: event.target.value })} placeholder="Ex.: Mercearia da Praça" />{errors.name && <small className="field-error">{errors.name}</small>}</label>

      <fieldset className="kind-field">
        <legend className="field-label">Tipo</legend>
        <div className="chips wrap">
          {businessKinds.map(kind => <button type="button" key={kind.id} className={`chip ${form.category === kind.id ? 'selected' : ''}`} aria-pressed={form.category === kind.id} onClick={() => update({ category: kind.id })}>{kind.name}</button>)}
        </div>
        {errors.category && <small className="field-error">{errors.category}</small>}
      </fieldset>

      <label>O que vende ou faz <span className="optional">(opcional)</span><textarea rows="3" maxLength={300} value={form.description} onChange={event => update({ description: event.target.value })} placeholder="Ex.: Pão de queijo, verduras, gás e água." />{errors.description && <small className="field-error">{errors.description}</small>}</label>
      <label>Endereço<input value={form.address} maxLength={120} onChange={event => update({ address: event.target.value })} placeholder="Ex.: Rua João Ramos, 120, perto da praça" />{errors.address && <small className="field-error">{errors.address}</small>}</label>

      <div className="spot-field">
        <span className="field-label">Onde fica no mapa</span>
        <small className="hint">Toque no mapa no lugar do comércio. Arraste para mover e use + e − para aproximar.</small>
        <SketchMap className="compact" picked={form.lat != null ? { lat: form.lat, lon: form.lon } : null} focus={focus}
          onPick={(lat, lon) => update({ lat, lon })} />
        {errors.spot && <small className="field-error">{errors.spot}</small>}
        <small className="hint">O endereço e o ponto ficam públicos. Se você atende em casa, pode marcar só a rua, sem o número.</small>
      </div>

      <label>Horário <span className="optional">(opcional)</span><input value={form.hours} maxLength={120} onChange={event => update({ hours: event.target.value })} placeholder="Ex.: Segunda a sábado, 7h às 18h" />{errors.hours && <small className="field-error">{errors.hours}</small>}</label>
      <label>Telefone <span className="optional">(opcional)</span><input type="tel" autoComplete="tel" maxLength={20} value={form.phone} onChange={event => update({ phone: event.target.value })} placeholder="(38) 99999-1234" />{errors.phone && <small className="field-error">{errors.phone}</small>}</label>
      {form.phone.trim() && <label className="check"><input type="checkbox" checked={form.whatsapp} onChange={event => update({ whatsapp: event.target.checked })} /> Este número tem WhatsApp</label>}

      <p className="hint">Ao enviar, você confirma que é responsável pelo comércio e concorda com as <button type="button" className="inline-link" onClick={() => navigate('/regras')}>regras</button> e os <button type="button" className="inline-link" onClick={() => navigate('/termos')}>termos de uso</button>.</p>
      <button className="primary-button" disabled={saving || (user && needsCpf)}>{saving ? 'Enviando...' : 'Enviar para conferir'} <ArrowRight size={20} /></button>
    </form>
    {id && <button className="link-button danger" onClick={remove}>Tirar este comércio do mapa</button>}
  </div>;
}
