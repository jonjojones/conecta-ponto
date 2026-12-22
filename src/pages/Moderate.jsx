import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Trash2 } from 'lucide-react';
import { api, mode } from '../api.js';
import { categoryById, reportReasons, timeAgo } from '../data.js';
import { Empty, Tag } from '../ui.jsx';

const reasonLabel = id => reportReasons.find(reason => reason.id === id)?.label || id;

// Moderators only. Shows reported posts and posts hidden by reports from established accounts.
export default function Moderate({ navigate, user, signIn, isModerator, notify, fail }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!isModerator) { setLoading(false); return; }
    let active = true;
    // Retry deleting photos of removed posts that an earlier attempt left behind.
    api.deleteRemovedPhotos().catch(() => {});
    setLoading(true);
    setFailed(false);
    api.moderationQueue().then(({ data, error }) => {
      if (!active) return;
      if (error) setFailed(true); else setItems(data || []);
      setLoading(false);
    });
    return () => { active = false; };
  }, [isModerator, version]);

  if (!user) return <div className="page"><h1>Revisar denúncias</h1><Empty title="Entre para continuar" action={<button className="primary-button" onClick={signIn}>Entrar com Google</button>} /></div>;
  if (!isModerator) return <div className="page"><h1>Revisar denúncias</h1><Empty title="Só para a administração">Esta página é usada por quem cuida do mural.</Empty></div>;

  async function decide(item, action) {
    if (action === 'remove' && !window.confirm(`Remover “${item.title}” do mural? Quem publicou será avisado.`)) return;
    setBusy(item.id);
    const { error } = await api.moderatePost(item.id, action);
    setBusy('');
    if (error) { fail('Não foi possível salvar a decisão.'); return; }
    notify(action === 'remove' ? 'Publicação removida. Quem publicou foi avisado.' : 'Publicação mantida no mural.');
    setVersion(value => value + 1);
  }

  return <div className="page moderate">
    <button className="back-link" onClick={() => navigate('/meus')}><ArrowLeft size={20} /> Voltar</button>
    <h1>Revisar denúncias</h1>
    {mode === 'demo' && <p className="muted">Na demonstração, você mesmo faz o papel da administração.</p>}
    {loading ? <p className="loading">Carregando...</p>
      : failed ? <Empty title="Não foi possível carregar" action={<button className="secondary-button" onClick={() => setVersion(value => value + 1)}>Tentar de novo</button>} />
        : !items.length ? <Empty icon={<Check size={32} />} title="Nada para revisar">Quando alguém denunciar uma publicação, ela aparece aqui.</Empty>
          : <ul className="row-list">{items.map(item => {
            const counts = Object.entries((item.reasons || []).reduce((all, reason) => ({ ...all, [reason]: (all[reason] || 0) + 1 }), {}));
            return <li key={item.id} className="panel moderation-item">
              <div className="post-meta"><Tag post={item} /><span>{categoryById(item.category)?.name}</span><span className="post-time">{timeAgo(item.created_at)}</span></div>
              <h2>{item.title}</h2>
              {item.status === 'pending' && <p className="closed-note review">Fora do mural até você decidir.</p>}
              {(item.photos || []).length > 0 && <div className="moderation-photos">{item.photos.map(path => <img key={path} src={api.photoUrl(path)} alt="" />)}</div>}
              <p className="post-body">{item.description}</p>
              <p><strong>{item.report_count === 1 ? '1 denúncia' : `${item.report_count} denúncias`}:</strong> {counts.map(([reason, count]) => `${reasonLabel(reason)}${count > 1 ? ` (${count})` : ''}`).join(', ') || 'nenhuma em aberto'}</p>
              {item.report_count > 0 && <p className="muted">{item.cleared
                ? 'Você já manteve esta publicação antes, então as denúncias não a tiram do mural. Ela volta a poder sair se quem publicou mudar o texto ou as fotos.'
                : `${item.counting_reports ?? item.report_count} de ${item.report_count} contam para tirar do mural (contas com CPF há 7 dias ou mais e sem denúncia recusada nos últimos 90 dias). Com 3, ela sai até você decidir.`}</p>}
              {(item.notes || []).length > 0 && <ul className="report-notes">{item.notes.map((note, index) => <li key={index}>“{note}”</li>)}</ul>}
              <div className="owner-actions">
                <button className="secondary-button" disabled={busy === item.id} onClick={() => decide(item, 'keep')}><Check size={18} /> Está tudo certo, manter</button>
                <button className="danger-button" disabled={busy === item.id} onClick={() => decide(item, 'remove')}><Trash2 size={18} /> Remover</button>
              </div>
            </li>;
          })}</ul>}
  </div>;
}
