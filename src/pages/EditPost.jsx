import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { api } from '../api.js';
import { categoryById, kinds, places, takesPrice, takesRide, validatePost } from '../data.js';
import { postToEditForm } from '../postEdit.js';
import { Empty, RideFields } from '../ui.jsx';

// Correct a post (/p/<id>/editar). Kind, category and photos stay; the rest can change.
export default function EditPost({ id, navigate, user, signIn, needsCpf, cpfGate, onCpfMissing, notify, fail }) {
  const [post, setPost] = useState(null);
  const [form, setForm] = useState(null);
  const [state, setState] = useState('loading');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await api.getPost(id);
      if (!active) return;
      if (error) { setState('error'); return; }
      setPost(data);
      if (data) setForm(postToEditForm(data));
      setState('ready');
    })();
    return () => { active = false; };
  }, [id]);

  const back = () => navigate(`/p/${encodeURIComponent(id)}`);
  const header = <button className="back-link" onClick={back}><ArrowLeft size={20} /> Voltar</button>;

  if (state === 'loading') return <div className="page"><p className="loading">Carregando...</p></div>;
  if (state === 'error') return <div className="page">{header}<Empty title="Não foi possível abrir esta publicação">Confira sua internet e tente de novo.</Empty></div>;
  if (!post) return <div className="page"><Empty title="Publicação não encontrada" action={<button className="primary-button" onClick={() => navigate('/')}>Voltar ao mural</button>}>Ela pode ter sido encerrada ou removida.</Empty></div>;
  if (!user) return <div className="page">{header}<h1>Editar publicação</h1><p>Entre com a conta que publicou para editar.</p><button className="primary-button" onClick={signIn}>Entrar com Google</button></div>;
  if (post.author_id !== user.id) return <div className="page">{header}<Empty title="Só quem publicou pode editar">Esta publicação é de outra pessoa.</Empty></div>;
  if (post.status !== 'active') return <div className="page">{header}<Empty title="Esta publicação não pode ser editada">Só dá para editar o que está no mural.</Empty></div>;

  const update = changes => {
    setForm(previous => ({ ...previous, ...changes }));
    // A corrected field loses its error message.
    setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !(key in changes))));
  };
  const showPrice = takesPrice(form.kind, form.category);
  const ride = takesRide(form.kind, form.category);

  async function save(event) {
    event.preventDefault();
    const input = { ...form, price: showPrice ? form.price : '' };
    const found = validatePost(input);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const { error } = await api.editPost(post, input);
    setSaving(false);
    if (error) {
      if (error.code === 'CPF01') { onCpfMissing(); return; }
      fail(error.code === 'RATE1' ? 'Você já editou 10 vezes hoje. Tente de novo amanhã.'
        : error.code === '22023' ? 'Não foi possível salvar: esta publicação pode ter saído do mural. Confira e tente de novo.'
          : 'Não foi possível salvar. Confira sua internet e tente de novo.');
      return;
    }
    notify('Pronto! A publicação foi atualizada.');
    back();
  }

  return <div className="page publish edit-post">
    {header}
    <p className="step-label">{kinds[form.kind].label} · {categoryById(form.category)?.name}</p>
    <h1>Editar publicação</h1>
    {needsCpf && cpfGate('editar')}
    <form className="form" onSubmit={save}>
      {ride && <RideFields form={form} errors={errors} update={update} idPrefix="editar" />}
      <label>Título<input value={form.title} maxLength={100} onChange={event => update({ title: event.target.value })} />{errors.title && <small className="field-error">{errors.title}</small>}</label>
      <label>Detalhes<textarea rows="5" maxLength={2000} value={form.description} onChange={event => update({ description: event.target.value })} />{errors.description && <small className="field-error">{errors.description}</small>}</label>
      {showPrice && <label>Preço <span className="optional">(se tiver)</span><input inputMode="decimal" value={form.price} maxLength={15} onChange={event => update({ price: event.target.value })} placeholder="R$ 0,00" />{errors.price && <small className="field-error">{errors.price}</small>}</label>}
      <label>{ride ? 'De onde sai?' : 'Onde?'} <span className="optional">(bairro ou comunidade)</span><input value={form.location} maxLength={100} onChange={event => update({ location: event.target.value })} list="lugares-editar" /><datalist id="lugares-editar">{places.map(place => <option key={place} value={place} />)}</datalist>{errors.location && <small className="field-error">{errors.location}</small>}</label>
      <label>Seu WhatsApp <span className="optional">(opcional)</span><input type="tel" autoComplete="tel" maxLength={20} value={form.whatsapp} onChange={event => update({ whatsapp: event.target.value })} placeholder="(38) 99999-1234" />{errors.whatsapp && <small className="field-error">{errors.whatsapp}</small>}</label>
      <p className="hint">A publicação mostra que foi editada, para quem já respondeu saber que mudou. O tipo, a categoria e as fotos não mudam; para isso, encerre e publique de novo.</p>
      <button className="primary-button" disabled={saving || needsCpf}>{saving ? 'Salvando...' : 'Salvar alterações'} <Check size={20} /></button>
      <button type="button" className="secondary-button" onClick={back}>Cancelar</button>
    </form>
  </div>;
}
