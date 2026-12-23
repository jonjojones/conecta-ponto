import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, EllipsisVertical, ExternalLink, Menu, Share, SquarePlus, X } from 'lucide-react';

// A bottom sheet that shows how to put the app on the home screen, written for the phone in hand.
// `kind` comes from phoneKind() in install.js; `installPrompt` is Android's own install dialog,
// when the browser offers one (one tap instead of the menu steps).

const addToHomeIphone = [
  { icon: SquarePlus, title: 'Toque em “Adicionar à Tela de Início”', detail: 'Se não estiver na lista, role para baixo ou toque em “Mais”.' },
  { icon: Check, title: 'Toque em “Adicionar”', detail: 'Pronto: o Conecta Ponto aparece junto com seus aplicativos.' }
];

const guides = {
  'iphone-safari': {
    steps: [
      { icon: Share, title: 'Toque no botão Compartilhar', detail: 'É o quadrado com uma seta para cima, na barra do Safari. Se não aparecer, toque antes nos três pontinhos (⋯).' },
      ...addToHomeIphone
    ]
  },
  'iphone-other': {
    steps: [
      { icon: Share, title: 'Toque no botão Compartilhar', detail: 'Fica perto do endereço do site. Se não achar, abra o menu (⋯ ou ☰) e procure “Compartilhar”.' },
      ...addToHomeIphone
    ]
  },
  android: {
    steps: [
      { icon: EllipsisVertical, title: 'Toque no menu ⋮', detail: 'São os três pontinhos no canto de cima, à direita.' },
      { icon: Download, title: 'Toque em “Instalar app” ou “Adicionar à tela inicial”', detail: 'O nome muda um pouco de um celular para outro.' },
      { icon: Check, title: 'Confirme em “Instalar”', detail: 'Pronto: o Conecta Ponto aparece junto com seus aplicativos.' }
    ]
  },
  samsung: {
    steps: [
      { icon: Menu, title: 'Toque no menu ☰', detail: 'São as três linhas no canto de baixo, à direita.' },
      { icon: SquarePlus, title: 'Toque em “Adicionar página a” e escolha “Tela inicial”', detail: 'Em alguns celulares aparece direto “Adicionar à tela inicial”.' },
      { icon: Check, title: 'Toque em “Adicionar”', detail: 'Pronto: o Conecta Ponto aparece junto com seus aplicativos.' }
    ]
  },
  'in-app': {
    lead: 'Você abriu o Conecta Ponto por dentro de outro aplicativo. Para salvar na tela, abra primeiro no navegador do celular:',
    steps: [
      { icon: EllipsisVertical, title: 'Toque no menu (⋯ ou ⋮)', detail: 'Fica no canto de cima da tela.' },
      { icon: ExternalLink, title: 'Toque em “Abrir no navegador”', detail: 'Pode aparecer como “Abrir no Safari” ou “Abrir no Chrome”.' },
      { icon: Check, title: 'Lá, siga as instruções que vão aparecer', detail: 'São só três toques.' }
    ]
  }
};

export default function InstallGuide({ kind, installPrompt, onInstall, onClose }) {
  // People can switch to the other phone's instructions if we guessed wrong.
  const [shown, setShown] = useState(kind);
  const closeRef = useRef(null);
  const guide = guides[shown] || guides.android;
  const canPrompt = Boolean(installPrompt) && (shown === 'android' || shown === 'samsung');
  const family = shown.startsWith('iphone') ? 'iphone' : shown === 'in-app' ? '' : 'android';

  useEffect(() => {
    closeRef.current?.focus();
    const key = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return <div className="install-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <button ref={closeRef} className="install-close" onClick={onClose} aria-label="Fechar"><X size={22} /></button>
      <div className="install-head">
        <img src="/apple-touch-icon.png" alt="" width="56" height="56" />
        <div>
          <h2 id="install-title">Coloque o Conecta Ponto na tela do celular</h2>
          <p>Ele fica como um aplicativo: abre com um toque, sem procurar o site.</p>
        </div>
      </div>

      {canPrompt && <>
        <button className="primary-button install-now" onClick={onInstall}><Download size={20} /> Instalar o aplicativo</button>
        <p className="install-or">ou faça pelo menu do navegador:</p>
      </>}
      {guide.lead && <p className="install-lead">{guide.lead}</p>}

      <ol className="install-steps">
        {guide.steps.map((step, index) => <li key={step.title}>
          <span className="install-step-number" aria-hidden="true">{index + 1}</span>
          <span className="install-step-icon" aria-hidden="true"><step.icon size={22} /></span>
          <span><strong>{step.title}</strong><small>{step.detail}</small></span>
        </li>)}
      </ol>

      <div className="install-foot">
        {family && <div className="install-switch" role="group" aria-label="Instruções para">
          <button className={family === 'iphone' ? 'selected' : ''} aria-pressed={family === 'iphone'} onClick={() => setShown(kind.startsWith('iphone') ? kind : 'iphone-safari')}>iPhone</button>
          <button className={family === 'android' ? 'selected' : ''} aria-pressed={family === 'android'} onClick={() => setShown(kind === 'samsung' ? 'samsung' : 'android')}>Android</button>
        </div>}
        <button className="link-button" onClick={onClose}>Agora não</button>
      </div>
    </section>
  </div>;
}
