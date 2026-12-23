import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, HandHelping, Megaphone, ShoppingBasket, X } from 'lucide-react';
import { api, mode } from '../api.js';
import { categories, categoryById, kinds, places, takesPrice, takesRide, validatePost } from '../data.js';
import { MAX_PHOTOS, photoProblem, shrinkPhoto } from '../photos.js';
import { readPostDraft, writePostDraft } from '../storage.js';
import { CategoryIcon, RideFields } from '../ui.jsx';

const examples = {
  preciso: { vendas: 'Ex.: Procuro ovos caipiras', servicos: 'Ex.: Preciso de um eletricista', trabalho: 'Ex.: Procuro trabalho como ajudante', caronas: 'Ex.: Preciso de carona para Pirapora', doacoes: 'Ex.: Preciso de roupa de frio para criança' },
  ofereco: { vendas: 'Ex.: Vendo queijo caseiro', servicos: 'Ex.: Faço consertos elétricos', trabalho: 'Ex.: Vaga para ajudante de obra', caronas: 'Ex.: Carona para Montes Claros', doacoes: 'Ex.: Doo um berço em bom estado' },
  aviso: { avisos: 'Ex.: Cachorro encontrado perto da praça' }
};
const kindIcons = { preciso: HandHelping, ofereco: ShoppingBasket, aviso: Megaphone };

export default function Publish({ navigate, user, signIn, needsCpf, cpfGate, onCpfMissing, notify, fail }) {
  const [draft, setDraft] = useState(() => readPostDraft().value);
  const [whatsapp, setWhatsapp] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Photos stay in memory only: they are too big for the saved draft.
  const [photos, setPhotos] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');

  useEffect(() => { writePostDraft(draft); }, [draft]);
  // Previews are released when a photo is removed and when the page closes.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach(photo => URL.revokeObjectURL(photo.url)), []);

  async function addPhotos(event) {
    const files = [...event.target.files];
    event.target.value = '';
    setPhotoError('');
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setPhotoError(`Dá para colocar até ${MAX_PHOTOS} fotos.`);
    setPhotoBusy(true);
    const added = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      const problem = photoProblem(file);
      if (problem) { setPhotoError(problem); continue; }
      try { added.push({ id: crypto.randomUUID(), ...(await shrinkPhoto(file)) }); } catch { setPhotoError('Não foi possível abrir esta foto. Tente outra.'); }
    }
    setPhotoBusy(false);
    setPhotos(previous => [...previous, ...added]);
  }

  function removePhoto(id) {
    const photo = photos.find(item => item.id === id);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhotos(previous => previous.filter(item => item.id !== id));
  }

  const update = changes => setDraft(previous => ({ ...previous, ...changes }));
  const step = !draft.kind ? 'kind' : !draft.category ? 'category' : 'form';

  async function submit(event) {
    event.preventDefault();
    const input = { ...draft, price: takesPrice(draft.kind, draft.category) ? draft.price : '', whatsapp, photos };
    if (!takesRide(draft.kind, draft.category)) Object.assign(input, { rideDestination: '', rideDate: '', rideSeats: '' });
    const found = validatePost(input);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!user) { signIn(); return; }
    setSaving(true);
    const { data: id, error, photosFailed } = await api.createPost(input, user);
    setSaving(false);
    if (error) {
      if (error.code === 'CPF01') { onCpfMissing(); return; }
      fail(error.code === 'RATE1'
        ? 'Você já publicou 5 vezes nas últimas 24 horas. Tente de novo amanhã.'
        : error.code === 'photo-upload'
          ? 'Não foi possível enviar as fotos. Confira sua internet, tente mais tarde (o limite é de 20 fotos por dia) ou publique sem fotos.'
          : error.code === 'demo-storage'
            ? 'Este aparelho não tem espaço para guardar o exemplo. Tente com menos fotos.'
            : 'Não foi possível publicar. Confira sua internet e tente de novo.');
      return;
    }
    const empty = { kind: '', category: '', title: '', description: '', location: '', price: '', rideDestination: '', rideDate: '', rideSeats: '' };
    setDraft(empty);
    // Saved now: this page closes right away, before the effect that saves drafts would run,
    // and the published post would otherwise come back the next time someone opens Publicar.
    writePostDraft(empty);
    setWhatsapp('');
    photos.forEach(photo => URL.revokeObjectURL(photo.url));
    setPhotos([]);
    if (photosFailed) fail('Sua publicação está no mural, mas as fotos não entraram.');
    notify(mode === 'demo' ? 'Exemplo publicado só neste aparelho.' : input.rideDate ? 'Pronto! Sua carona já está no mural até o dia da viagem.' : 'Pronto! Sua publicação já está no mural. Ela fica 30 dias.');
    navigate(`/p/${encodeURIComponent(id)}`);
  }

  if (step === 'kind') return <div className="page publish">
    <h1>O que você quer publicar?</h1>
    <div className="big-choices">
      {Object.entries(kinds).map(([id, kind]) => {
        const Icon = kindIcons[id];
        return <button key={id} className={`big-choice choice-${id}`} onClick={() => update({ kind: id, category: id === 'aviso' ? 'avisos' : '' })}>
          <Icon size={30} aria-hidden="true" /><span><strong>{kind.label}</strong><small>{kind.help}</small></span><ArrowRight size={22} aria-hidden="true" />
        </button>;
      })}
    </div>
  </div>;

  if (step === 'category') return <div className="page publish">
    <button className="back-link" onClick={() => update({ kind: '' })}><ArrowLeft size={20} /> Voltar</button>
    <h1>{draft.kind === 'preciso' ? 'Do que você precisa?' : 'O que você oferece?'}</h1>
    <div className="big-choices">
      {categories.filter(option => option.id !== 'avisos').map(option => <button key={option.id} className="big-choice" onClick={() => update({ category: option.id })}>
        <CategoryIcon id={option.id} size={30} /><span><strong>{option.name}</strong><small>{option.hint}</small></span><ArrowRight size={22} aria-hidden="true" />
      </button>)}
    </div>
  </div>;

  const showPrice = takesPrice(draft.kind, draft.category);
  const ride = takesRide(draft.kind, draft.category);
  return <div className="page publish">
    <button className="back-link" onClick={() => update(draft.kind === 'aviso' ? { kind: '', category: '' } : { category: '' })}><ArrowLeft size={20} /> Voltar</button>
    <p className="step-label">{kinds[draft.kind].label} · {categoryById(draft.category)?.name}</p>
    <h1>Conte para a cidade</h1>
    {user && needsCpf && cpfGate('publicar')}
    <form className="form" onSubmit={submit}>
      {ride && <RideFields form={draft} errors={errors} update={update} idPrefix="publicar" />}
      <label>Título<input value={draft.title} maxLength={100} onChange={event => update({ title: event.target.value })} placeholder={examples[draft.kind]?.[draft.category] || 'Escreva em poucas palavras'} />{errors.title && <small className="field-error">{errors.title}</small>}</label>
      <label>Detalhes<textarea rows="4" maxLength={2000} value={draft.description} onChange={event => update({ description: event.target.value })} placeholder="Quando, quanto, como combinar. Não coloque seu endereço exato." />{errors.description && <small className="field-error">{errors.description}</small>}</label>
      <div className="photo-field">
        <span className="field-label">Fotos <span className="optional">(opcional, até {MAX_PHOTOS})</span></span>
        <div className="photo-picker">
          {photos.map((photo, index) => <div key={photo.id} className="photo-thumb">
            <img src={photo.url} alt={`Foto ${index + 1}`} />
            <button type="button" onClick={() => removePhoto(photo.id)} aria-label={`Tirar foto ${index + 1}`}><X size={16} /></button>
          </div>)}
          {photos.length < MAX_PHOTOS && <label className="photo-add">
            <Camera size={26} aria-hidden="true" />
            <span>{photoBusy ? 'Preparando...' : photos.length ? 'Mais uma' : 'Pôr foto'}</span>
            <input type="file" accept="image/*" multiple disabled={photoBusy} onChange={addPhotos} />
          </label>}
        </div>
        {photoError && <small className="field-error">{photoError}</small>}
        <small className="hint">Uma foto ajuda muito a vender. Não mostre placas de carro, documentos nem o rosto de quem não deixou.</small>
      </div>
      {showPrice && <label>Preço <span className="optional">(se tiver)</span><input inputMode="decimal" value={draft.price} maxLength={15} onChange={event => update({ price: event.target.value })} placeholder="R$ 0,00" />{errors.price && <small className="field-error">{errors.price}</small>}</label>}
      <label>{ride ? 'De onde sai?' : 'Onde?'} <span className="optional">(bairro ou comunidade)</span><input value={draft.location} maxLength={100} onChange={event => update({ location: event.target.value })} placeholder={ride ? 'Ex.: Praça Santana, Centro' : 'Ex.: Centro, Bom Jardim, beira do rio'} list="lugares" /><datalist id="lugares">{places.map(place => <option key={place} value={place} />)}</datalist>{errors.location && <small className="field-error">{errors.location}</small>}</label>
      <label>Seu WhatsApp <span className="optional">(opcional)</span><input type="tel" autoComplete="tel" maxLength={20} value={whatsapp} onChange={event => setWhatsapp(event.target.value)} placeholder="(38) 99999-1234" />{errors.whatsapp && <small className="field-error">{errors.whatsapp}</small>}</label>
      <p className="hint">{whatsapp.trim() ? 'Seu número vai aparecer na publicação para as pessoas chamarem você.' : 'Sem WhatsApp, as pessoas respondem aqui no aplicativo e você vê em “Meus”.'}</p>
      {!user && <p className="hint">Para publicar, você vai entrar com sua conta Google. O que você escreveu fica guardado.</p>}
      <p className="hint">Ao publicar, você concorda com as <button type="button" className="inline-link" onClick={() => navigate('/regras')}>regras do mural</button> e os <button type="button" className="inline-link" onClick={() => navigate('/termos')}>termos de uso</button>.</p>
      <button className="primary-button" disabled={saving || photoBusy || (user && needsCpf)}>{saving ? (photos.length ? 'Enviando fotos...' : 'Publicando...') : user ? 'Publicar no mural' : 'Entrar e publicar'} <ArrowRight size={20} /></button>
    </form>
  </div>;
}
