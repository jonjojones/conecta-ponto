import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Sketch from '../Sketch.jsx';

export default function City({ navigate }) {
  return <div className="page city">
    <button className="back-link" onClick={() => navigate('/meus')}><ArrowLeft size={20} /> Voltar</button>
    <div className="city-sketch"><Sketch /></div>
    <h1>Conheça Ponto Chique</h1>
    <p>Ponto Chique fica no norte de Minas Gerais, na margem direita do Rio São Francisco. É uma cidade com uma história ligada ao rio e à vida na roça. No Censo de 2022, eram 3.747 moradores.</p>
    <p>Segundo a Prefeitura, moradores de uma antiga comunidade às margens do Rio São Francisco formaram o povoado depois de enchentes. O município foi emancipado em 1995.</p>
    <p>A padroeira é Senhora Sant’Ana, que dá nome à Igreja Matriz e à paróquia. A cidade guarda tradições como a Folia de Reis e o batuque, ligado à cultura vazanteira de quem vive na beira do rio.</p>
    <div className="source-links">
      <a href="https://www.pontochique.mg.gov.br/institucional/historia" target="_blank" rel="noreferrer">História da cidade — Prefeitura <ArrowRight size={16} /></a>
      <a href="https://www.ibge.gov.br/cidades-e-estados/mg/ponto-chique.html" target="_blank" rel="noreferrer">Dados da cidade — IBGE <ArrowRight size={16} /></a>
      <a href="https://arquimoc.org/paroquias/paroquia-santana-ponto-chique/" target="_blank" rel="noreferrer">Paróquia Sant’Ana — Arquidiocese de Montes Claros <ArrowRight size={16} /></a>
      <a href="https://bdtd.ibict.br/vufind/Record/UFMG_77bfeee855b6cfaa102d8e9207b85fca" target="_blank" rel="noreferrer">O batuque de Ponto Chique — estudo da UFMG <ArrowRight size={16} /></a>
    </div>
    <p className="muted">O desenho é uma ilustração, não um retrato exato. Fontes consultadas em dezembro de 2026.</p>
  </div>;
}
