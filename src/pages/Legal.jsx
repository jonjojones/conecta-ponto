import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { CONTACT_EMAIL, LEGAL_UPDATED, RESPONSIBLE_NAME } from '../data.js';

// Rules, privacy notice and terms of use, in plain Portuguese. Drafts: they must be reviewed by
// a lawyer before launch, especially the parts about the CPF and the LGPD.

function Contact() {
  return CONTACT_EMAIL
    ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    : <strong>[e-mail de contato a definir]</strong>;
}

function LegalPage({ navigate, title, intro, children }) {
  return <div className="page legal">
    <button className="back-link" onClick={() => window.history.length > 1 ? window.history.back() : navigate('/')}><ArrowLeft size={20} /> Voltar</button>
    <h1>{title}</h1>
    {intro && <p className="legal-intro">{intro}</p>}
    {children}
    <p className="muted">Atualizado em {LEGAL_UPDATED}. Dúvidas: <Contact />.</p>
    <nav className="legal-links" aria-label="Outros documentos">
      <button className="link-button" onClick={() => navigate('/regras')}>Regras do mural</button>
      <button className="link-button" onClick={() => navigate('/privacidade')}>Privacidade</button>
      <button className="link-button" onClick={() => navigate('/termos')}>Termos de uso</button>
    </nav>
  </div>;
}

export function Rules({ navigate }) {
  return <LegalPage navigate={navigate} title="Regras do mural"
    intro="O mural é de todo mundo. Para ele continuar útil e seguro, combine com a gente:">
    <section className="panel">
      <h2>Pode publicar</h2>
      <ul>
        <li>O que você precisa: um serviço, uma carona, um produto, uma ajuda.</li>
        <li>O que você vende ou oferece, com preço se quiser.</li>
        <li>Vagas de trabalho e quem procura trabalho.</li>
        <li>Doações: o que você quer doar ou precisa receber, sem cobrar nada.</li>
        <li>Avisos para a cidade: eventos, achados e perdidos, recados.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>Não pode</h2>
      <ul>
        <li><strong>Golpe ou mentira:</strong> anunciar o que não tem, pedir dinheiro adiantado e sumir, se passar por outra pessoa.</li>
        <li><strong>Ofensa:</strong> xingamento, ameaça, preconceito de cor, religião, origem, sexo ou deficiência.</li>
        <li><strong>Expor os outros:</strong> foto, nome, telefone ou endereço de alguém sem a pessoa deixar; fofoca ou acusação contra alguém.</li>
        <li><strong>Venda proibida ou perigosa:</strong> armas e munição, remédios controlados, bebida ou cigarro para menor, animais silvestres, peixe pescado fora das regras (como na piracema), produto roubado ou falsificado.</li>
        <li><strong>Propaganda política ou eleitoral.</strong></li>
        <li><strong>Repetição:</strong> publicar a mesma coisa várias vezes ou encher o mural de propaganda.</li>
        <li>Conteúdo sexual, ou qualquer coisa envolvendo menores de idade.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>Como a gente cuida</h2>
      <ul>
        <li>Viu algo errado? Toque em “Denunciar publicação”. Quem publicou não fica sabendo quem denunciou.</li>
        <li>Com três denúncias de pessoas diferentes, com CPF confirmado há pelo menos 7 dias, a publicação sai do mural até a administração olhar. Toda denúncia chega à administração, mesmo as que não tiram a publicação do mural.</li>
        <li>A administração pode manter ou remover a publicação. Quem publicou recebe um aviso em “Meus”.</li>
        <li>Quem insistir em quebrar as regras pode perder a conta.</li>
        <li>Discorda de uma remoção? Escreva para <Contact /> contando o que aconteceu.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>Para negociar com segurança</h2>
      <ul>
        <li>Combine a entrega em lugar movimentado, como a Praça Santana, de dia.</li>
        <li>Veja o produto antes de pagar. Desconfie de quem pede Pix adiantado.</li>
        <li>Não mande foto de documento nem senha para ninguém.</li>
        <li>O Conecta Ponto não participa das conversas, pagamentos ou entregas: o combinado é entre vocês.</li>
      </ul>
    </section>
  </LegalPage>;
}

export function Privacy({ navigate }) {
  return <LegalPage navigate={navigate} title="Privacidade"
    intro="Aqui explicamos, sem complicação, quais dados o Conecta Ponto usa, para quê e quem vê. Seguimos a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).">
    <section className="panel">
      <h2>Quem cuida dos dados</h2>
      <p>O Conecta Ponto é um mural feito por {RESPONSIBLE_NAME}. Não é um site da Prefeitura. Para qualquer pedido sobre seus dados, escreva para <Contact />.</p>
    </section>
    <section className="panel">
      <h2>O que coletamos e para quê</h2>
      <ul>
        <li><strong>Conta Google</strong> (nome, e-mail e foto que o Google informa): para você entrar e para a gente saber quem publicou cada coisa. Seu e-mail não aparece no mural.</li>
        <li><strong>CPF:</strong> só para garantir uma conta por pessoa e evitar perfis falsos. <strong>Não guardamos o número.</strong> Guardamos apenas um código feito a partir dele, que serve para conferir se o mesmo CPF já foi usado em outra conta. Ninguém vê esse código no aplicativo.</li>
        <li><strong>Suas publicações</strong> (título, detalhes, fotos, preço, lugar aproximado e, se você quiser, seu WhatsApp): ficam visíveis para qualquer pessoa no mural, porque esse é o objetivo do mural.</li>
        <li><strong>Comércios no mapa</strong> (nome, tipo, o que vende, endereço, ponto no mapa, horário e, se você quiser, telefone): ficam visíveis para qualquer pessoa depois que a administração confere. Se você atende em casa, pode marcar só a rua.</li>
        <li><strong>Fotos:</strong> o aplicativo diminui a foto no seu celular antes de enviar, e isso apaga dados escondidos dela, como o lugar onde foi tirada.</li>
        <li><strong>Respostas:</strong> só você e quem publicou veem. Seu WhatsApp aparece para essa pessoa só se você marcar a opção.</li>
        <li><strong>Denúncias:</strong> guardamos quem denunciou, para contar cada pessoa uma vez só. Pelo aplicativo, nem quem publicou nem a administração veem quem foi.</li>
        <li><strong>Avisos em “Meus”:</strong> respostas recebidas, publicação perto de sair do mural, decisões da administração.</li>
        <li><strong>No seu aparelho:</strong> o rascunho da publicação (sem o WhatsApp) e algumas preferências, como avisos que você fechou.</li>
      </ul>
      <p>Não vendemos seus dados, não usamos para propaganda e não fazemos perfil de ninguém.</p>
    </section>
    <section className="panel">
      <h2>Por que podemos usar esses dados</h2>
      <p>Usamos os dados para prestar o serviço que você pediu ao criar a conta e publicar (LGPD, art. 7º, V) e, no caso do CPF e das denúncias, para proteger as pessoas do mural contra fraude e abuso (legítimo interesse, art. 7º, IX).</p>
    </section>
    <section className="panel">
      <h2>Quem mais participa</h2>
      <ul>
        <li><strong>Supabase:</strong> guarda o banco de dados, as contas e as fotos, em servidores nos Estados Unidos.</li>
        <li><strong>Cloudflare:</strong> entrega o site.</li>
        <li><strong>Google:</strong> faz o login e fornece as letras (fontes) do site.</li>
        <li><strong>WhatsApp:</strong> quando você toca em “Chamar no WhatsApp”, a conversa acontece no WhatsApp, com as regras dele.</li>
      </ul>
      <p>Como esses serviços ficam fora do Brasil, seus dados são transferidos para outros países, com as garantias contratuais que esses serviços oferecem (LGPD, art. 33).</p>
    </section>
    <section className="panel">
      <h2>Por quanto tempo</h2>
      <ul>
        <li>Publicações ficam 30 dias no mural. Depois saem do mural, mas continuam guardadas, ligadas à sua conta, até você pedir para apagar.</li>
        <li>Comércios ficam no mapa até você ou a administração tirarem. Depois de tirados, os dados continuam guardados, ligados à sua conta, até você pedir para apagar.</li>
        <li>As fotos continuam guardadas, num endereço difícil de adivinhar, até serem apagadas a seu pedido. Quando a administração remove uma publicação, as fotos dela são apagadas.</li>
        <li>A conta e o código do CPF ficam até você pedir para apagar a conta.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>Seus direitos</h2>
      <p>Você pode pedir, a qualquer momento: para saber quais dados temos sobre você, corrigir, apagar publicações, fotos ou a conta inteira, e receber uma cópia dos seus dados. Escreva para <Contact /> do e-mail da sua conta Google. Respondemos em até 15 dias. Se não ficar satisfeito, você pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD).</p>
      <p>Você mesmo pode, pelo aplicativo, encerrar suas publicações e retirar suas respostas.</p>
    </section>
    <section className="panel">
      <h2>Idade</h2>
      <p>O Conecta Ponto é para maiores de 18 anos.</p>
    </section>
  </LegalPage>;
}

export function Terms({ navigate }) {
  return <LegalPage navigate={navigate} title="Termos de uso"
    intro="Ao entrar e usar o Conecta Ponto, você concorda com estes termos, com as regras do mural e com a política de privacidade.">
    <section className="panel">
      <h2>O que é o Conecta Ponto</h2>
      <p>Um mural gratuito, feito por {RESPONSIBLE_NAME}, para quem mora ou tem ligação com Ponto Chique, MG, publicar o que precisa, vende, oferece ou quer avisar. Não é um site da Prefeitura nem de nenhum órgão público.</p>
    </section>
    <section className="panel">
      <h2>Sua conta</h2>
      <ul>
        <li>Você precisa ter 18 anos ou mais.</li>
        <li>Cada pessoa pode ter uma conta só. O CPF informado tem que ser seu. Usar o CPF de outra pessoa é proibido e pode ser crime.</li>
        <li>Você cuida do acesso à sua conta Google.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>O que você publica</h2>
      <ul>
        <li>Você é responsável pelo que publica e pelas fotos que envia, e precisa ter direito de usá-las.</li>
        <li>Suas publicações ficam públicas no mural enquanto estiverem ativas. Ao publicar, você permite que o Conecta Ponto as mostre no mural e as compartilhe por link.</li>
        <li>Publicações que quebram as <button className="inline-link" onClick={() => navigate('/regras')}>regras do mural</button> podem ser escondidas ou removidas, e a conta pode ser bloqueada.</li>
      </ul>
    </section>
    <section className="panel">
      <h2>Negócios entre moradores</h2>
      <p>O Conecta Ponto só aproxima as pessoas. Não vende nada, não recebe pagamentos, não garante produtos ou serviços e não participa das conversas no WhatsApp. Qualquer acordo, pagamento ou entrega é responsabilidade de quem combinou.</p>
    </section>
    <section className="panel">
      <h2>Funcionamento</h2>
      <p>O mural é oferecido como está, de graça, e pode ficar fora do ar, mudar ou ser encerrado. Quando mudarmos estes termos, avisamos no aplicativo.</p>
    </section>
    <section className="panel">
      <h2>Lei aplicável</h2>
      <p>Estes termos seguem as leis do Brasil, incluindo o Marco Civil da Internet e a LGPD. Antes de qualquer outra medida, escreva para <Contact /> e vamos tentar resolver juntos.</p>
    </section>
  </LegalPage>;
}
