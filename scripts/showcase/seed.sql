-- Showcase data for demonstrations: fictional residents, posts, replies and businesses.
-- Everything here is made up. Remove it all with scripts/showcase/remove.sql before the real launch.
--
-- How it is marked, so removal is exact:
--   accounts    ids 5eed0000-…, e-mails @exemplo.invalid, app metadata {"showcase": true}
--   posts       ids 5eed1000-… (including the two on the owner's own account, see step 3)
--   businesses  ids 5eed2000-…
-- Replies and notifications go with their posts and accounts.
--
-- The mock accounts cannot sign in: no password, an e-mail domain that cannot receive mail, and banned.
-- They have no CPF: this script runs without a signed-in user, which the CPF and rate-limit checks
-- skip (as for any SQL editor work), so no real person's CPF can be blocked by a made-up one.
-- No WhatsApp numbers: a made-up number could belong to someone; people reply in the app instead.
--
-- Run (after review): supabase db query --remote --yes -f scripts/showcase/seed.sql
-- It can be run again: it first removes the earlier showcase data.

begin;

-- Remove any earlier showcase data first (the same statements as remove.sql).
delete from public.notifications where entity_id::text like '5eed1000-%';
delete from public.publications where id::text like '5eed1000-%';
delete from public.businesses where id::text like '5eed2000-%';
delete from auth.users
where id::text like '5eed0000-%' and email like '%@exemplo.invalid' and raw_app_meta_data ->> 'showcase' = 'true';

-- The owner's account (the only moderator) gets two posts with replies, so the reply inbox and
-- notifications can be shown. Replies are private to the author and the replier.
create temporary table showcase_owner on commit drop as
select user_id as id from private.moderators order by added_at limit 1;

-- 1. Fictional residents.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, banned_until,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', ('5eed0000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
  'authenticated', 'authenticated', 'morador' || n || '@exemplo.invalid', '', now() - interval '20 days',
  '{"provider": "email", "providers": ["email"], "showcase": true}'::jsonb,
  jsonb_build_object('full_name', name, 'showcase', true),
  now() - interval '20 days', now() - interval '20 days', '2999-01-01'::timestamptz, '', '', '', ''
from (values
  (1, 'Dona Cida'), (2, 'Seu Antônio'), (3, 'Juliana'), (4, 'Marcos'), (5, 'Dona Lurdes'),
  (6, 'Zé do Barco'), (7, 'Patrícia'), (8, 'Renato'), (9, 'Dona Fia'), (10, 'Gabriel'),
  (11, 'Seu Joaquim'), (12, 'Tânia')
) as people(n, name);

-- 2. Posts. created_at is spread over the last days; requests get their 30 days explicitly
-- (offers and notices get theirs from the expiry trigger).
create temporary table showcase_posts (
  n integer, author integer, type text, category text, title text, description text,
  location text, price numeric, minutes_ago integer
) on commit drop;

insert into showcase_posts values
  -- Vendas
  (1, 1, 'oferta', 'vendas', 'Queijo minas curado da roça', 'Queijo curado de 15 dias, feito com leite da nossa vaca. Tenho 6 peças esta semana. Entrego no Centro na sexta de manhã.', 'Bom Jardim', 38, 50),
  (2, 6, 'oferta', 'vendas', 'Peixe fresco do São Francisco', 'Curimatã, mandi e piau pescados hoje de madrugada. Limpo e corto na hora. Pode buscar na beira do rio até as 10h.', 'Beira do rio', 22, 95),
  (3, 9, 'oferta', 'vendas', 'Requeijão de corte e doce de leite', 'Requeijão moreno e doce de leite de tacho, tudo caseiro. Faço encomenda para festa também.', 'Caraíbas', 25, 260),
  (4, 4, 'oferta', 'vendas', 'Vendo geladeira duplex usada', 'Geladeira de 2 portas, 400 litros, funcionando bem. Estou vendendo porque comprei uma menor. Precisa buscar.', 'Centro', 650, 60 * 6),
  (5, 11, 'oferta', 'vendas', 'Mudas de manga, caju e acerola', 'Mudas enxertadas, prontas para plantar no começo das chuvas. Vendo a unidade ou faço preço para quem levar mais de 10.', 'Pé da Serra', 15, 60 * 27),
  (6, 3, 'pedido', 'vendas', 'Procuro ovos caipiras toda semana', 'Quero comprar 2 dúzias de ovos caipiras por semana para a casa. Se alguém tiver galinha solta e puder separar, me avise.', 'Centro', null, 60 * 9),
  (7, 12, 'oferta', 'vendas', 'Bolos e salgados por encomenda', 'Faço bolo de aniversário, coxinha, pastel e empadinha. Encomenda com 2 dias de antecedência. Aceito Pix.', 'Centro', null, 60 * 50),
  -- Serviços
  (8, 2, 'oferta', 'servicos', 'Eletricista com experiência', 'Faço instalação, troca de fiação, padrão da Cemig e conserto de chuveiro. Atendo no Centro e nas comunidades.', 'Centro', null, 60 * 3),
  (9, 7, 'oferta', 'servicos', 'Costura e ajuste de roupas', 'Barra de calça, ajuste de vestido, troca de zíper e conserto em geral. Pode deixar a peça aqui em casa.', 'Praça Santana', null, 60 * 30),
  (10, 5, 'pedido', 'servicos', 'Preciso de alguém para limpar o quintal', 'Quintal grande com mato alto, precisa roçar e juntar as folhas. Pago a diária. De preferência nesta semana.', 'Zona rural', null, 60 * 4),
  (11, 6, 'oferta', 'servicos', 'Conserto de motor de barco', 'Mexo com motor de rabeta e de popa. Faço revisão, troca de vela e regulagem. Busco o motor se for perto do rio.', 'Beira do rio', null, 60 * 75),
  (12, 10, 'oferta', 'servicos', 'Aulas de reforço de matemática', 'Sou estudante de licenciatura e dou reforço para o ensino fundamental e médio. Aulas de 1 hora, à tarde.', 'Centro', 30, 60 * 22),
  (13, 8, 'pedido', 'servicos', 'Procuro encanador para vazamento', 'A caixa d''água está vazando pela boia e a conta subiu. Preciso de alguém que olhe o quanto antes.', 'Centro', null, 35),
  -- Trabalho
  (14, 11, 'oferta', 'trabalho', 'Vaga de ajudante na colheita de feijão', 'Preciso de 3 pessoas para a colheita, por diária, durante umas duas semanas. Tem almoço. Combinar valor.', 'Repartimento', null, 60 * 12),
  (15, 3, 'pedido', 'trabalho', 'Procuro trabalho como diarista', 'Tenho experiência com limpeza de casa e passar roupa. Disponível de segunda a sexta. Tenho referências.', 'Centro', null, 60 * 28),
  (16, 12, 'oferta', 'trabalho', 'Lanchonete precisa de atendente', 'Vaga para atendente à noite, de quinta a domingo. Não precisa de experiência, ensinamos. Mandar mensagem.', 'Praça Santana', null, 60 * 40),
  (17, 4, 'pedido', 'trabalho', 'Pedreiro procura serviço', 'Faço reboco, contrapiso, assentamento de piso e pequenas reformas. Trabalho com capricho e cumpro o prazo.', 'Centro', null, 60 * 70),
  -- Caronas
  (18, 7, 'oferta', 'caronas', 'Carona para Montes Claros no sábado', 'Saio às 5h30 da praça e volto no fim da tarde. Tenho 3 vagas para dividir a gasolina.', 'Praça Santana', null, 60 * 5),
  (19, 9, 'pedido', 'caronas', 'Alguém vai a Pirapora na segunda?', 'Tenho consulta às 9h no hospital de Pirapora. Ajudo com a gasolina. Volto no mesmo dia.', 'Caraíbas', null, 60 * 16),
  (20, 2, 'oferta', 'caronas', 'Levo encomendas de Várzea da Palma', 'Vou toda quarta a Várzea da Palma e volto à tarde. Posso trazer remédio, peça ou compra pequena.', 'Centro', null, 60 * 48),
  -- Doações
  (21, 5, 'oferta', 'doacoes', 'Doo roupas de criança de 2 a 4 anos', 'Roupas em bom estado: bermudas, camisetas e dois casacos. Meu neto cresceu. É só vir buscar.', 'Centro', null, 60 * 2),
  (22, 10, 'pedido', 'doacoes', 'Preciso de material escolar', 'Meus dois filhos começam o ano sem caderno e mochila. Qualquer ajuda é bem-vinda, até material usado.', 'São Gregório', null, 60 * 20),
  (23, 1, 'oferta', 'doacoes', 'Doo um berço de madeira', 'Berço de madeira com colchão, desmontado. Está guardado e em bom estado. Prefiro dar para quem está precisando.', 'Bom Jardim', null, 60 * 36),
  (24, 8, 'pedido', 'doacoes', 'Procuro cadeira de rodas emprestada', 'Minha mãe quebrou o pé e vai precisar de cadeira de rodas por uns dois meses. Devolvo assim que ela melhorar.', 'Centro', null, 60 * 8),
  (25, 12, 'oferta', 'doacoes', 'Cestas básicas para famílias da zona rural', 'Estamos juntando alimentos para entregar no fim do mês. Quem quiser doar ou indicar uma família, é só responder.', 'Zona rural', null, 60 * 55),
  -- Avisos
  (26, 7, 'anuncio', 'avisos', 'Cachorro encontrado perto da praça', 'Cachorro caramelo, manso, com coleira vermelha. Está comigo até achar a família. Responda aqui se for seu.', 'Praça Santana', null, 60 * 7),
  (27, 11, 'anuncio', 'avisos', 'Feira da comunidade no domingo', 'Produtores e artesãos da região na praça, das 7h às 12h. Vai ter queijo, doce, verdura e artesanato.', 'Praça Santana', null, 60 * 26),
  (28, 3, 'anuncio', 'avisos', 'Perdi uma carteira marrom', 'Perdi uma carteira marrom com documentos entre a praça e o posto de saúde. Se alguém achar, por favor responda.', 'Centro', null, 60 * 14),
  (29, 9, 'anuncio', 'avisos', 'Ensaio da Folia de Reis', 'O ensaio da folia vai ser na quinta às 19h, no barracão perto da igreja. Quem quiser tocar ou cantar é bem-vindo.', 'Centro', null, 60 * 32),
  (30, 4, 'anuncio', 'avisos', 'Mutirão para limpar a beira do rio', 'Sábado às 7h vamos recolher lixo na beira do São Francisco. Traga luva e saco. Água e café por nossa conta.', 'Beira do rio', null, 60 * 44);

insert into public.publications (id, author_id, title, description, category, type, location, price, created_at, expires_at)
select ('5eed1000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
  ('5eed0000-0000-4000-8000-0000000000' || lpad(author::text, 2, '0'))::uuid,
  title, description, category, type, location, price,
  now() - make_interval(mins => minutes_ago),
  case when type = 'pedido' then now() - make_interval(mins => minutes_ago) + interval '30 days' end
from showcase_posts;

-- The three rides get their trips: Montes Claros on the next Saturday, Pirapora on the next
-- Monday, Várzea da Palma on the next Wednesday (after today, in Brazil). A trip leaves the mural when
-- its day ends, so run this again (or the seed) for a showcase on a later week.
with today as (select (now() at time zone 'America/Sao_Paulo')::date as d)
update public.publications p
set ride_destination = trip.destination,
    ride_seats = trip.seats,
    ride_date = (select d + 1 + ((trip.weekday - extract(dow from d)::int + 6) % 7) from today)
from (values
  (18, 'Montes Claros', 3, 6),
  (19, 'Pirapora', 1, 1),
  (20, 'Várzea da Palma', 2, 3)
) as trip(n, destination, seats, weekday)
where p.id = ('5eed1000-0000-4000-8000-0000000000' || lpad(trip.n::text, 2, '0'))::uuid;

-- 3. Two posts on the owner's account, each with replies from residents (these create the
-- owner's notifications through the usual trigger).
insert into public.publications (id, author_id, title, description, category, type, location, price, created_at, expires_at)
select '5eed1000-0000-4000-8000-000000000091'::uuid, o.id, 'Preciso de pedreiro para arrumar o telhado',
  'Algumas telhas quebraram com a chuva e está pingando na sala. Preciso de alguém para trocar as telhas e ver a calha.',
  'servicos', 'pedido', 'Centro', null, now() - interval '20 hours', now() - interval '20 hours' + interval '30 days'
from showcase_owner o
union all
select '5eed1000-0000-4000-8000-000000000092'::uuid, o.id, 'Vendo bicicleta aro 26',
  'Bicicleta aro 26, 18 marchas, pneus novos e freio revisado. Só vendo porque comprei uma moto.',
  'vendas', 'oferta', 'Centro', 280, now() - interval '30 hours', null
from showcase_owner o;

insert into public.request_responses (request_id, responder_id, message, created_at)
select post::uuid, ('5eed0000-0000-4000-8000-0000000000' || lpad(person::text, 2, '0'))::uuid, message, now() - make_interval(mins => minutes_ago)
from (values
  ('5eed1000-0000-4000-8000-000000000091', 4, 'Boa tarde! Sou pedreiro e mexo com telhado. Posso passar aí amanhã cedo para olhar e te passar o valor.', 600),
  ('5eed1000-0000-4000-8000-000000000091', 2, 'Tenho umas telhas coloniais sobrando aqui em casa, se precisar te vendo barato.', 420),
  ('5eed1000-0000-4000-8000-000000000091', 11, 'Meu sobrinho trabalha com isso e está sem serviço esta semana. Posso pedir para ele te procurar?', 180),
  ('5eed1000-0000-4000-8000-000000000092', 10, 'Oi! A bicicleta ainda está disponível? Aceita 250? Posso buscar hoje à tarde.', 900),
  ('5eed1000-0000-4000-8000-000000000092', 8, 'Tenho interesse. Ela tem bagageiro? Queria para ir trabalhar.', 240)
) as replies(post, person, message, minutes_ago)
where exists (select 1 from showcase_owner);

-- 4. Businesses on the map, already approved.
insert into public.businesses (id, owner_id, municipality_id, name, category, description, address, hours, lat, lon, status, reviewed_at, created_at, updated_at)
select ('5eed2000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
  ('5eed0000-0000-4000-8000-0000000000' || lpad(owner::text, 2, '0'))::uuid,
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', name, category, description, address, hours, lat, lon,
  'active', now() - interval '2 days', now() - interval '3 days', now() - interval '2 days'
from (values
  (1, 12, 'Lanchonete da Praça', 'comida', 'Salgados, sucos, açaí e prato feito no almoço.', 'Praça Santana, ao lado da igreja', 'Seg a sáb, 7h às 22h', -16.63262, -45.06405),
  (2, 1, 'Mercearia Bom Jardim', 'mercado', 'Arroz, feijão, produtos de limpeza, queijo e doce da roça.', 'Avenida Nestor Alves Clementino', 'Seg a sáb, 7h às 19h; dom, 7h às 12h', -16.63095, -45.06310),
  (3, 7, 'Ateliê de Costura', 'servicos', 'Ajustes, consertos e roupas sob medida.', 'Rua Antero Ramos', 'Seg a sex, 8h às 17h', -16.63180, -45.06190),
  (4, 3, 'Salão Beleza Ribeirinha', 'beleza', 'Corte, escova, manicure e sobrancelha.', 'Avenida João Campolina', 'Ter a sáb, 9h às 18h', -16.63400, -45.06350),
  (5, 6, 'Peixaria Beira-Rio', 'comida', 'Peixe fresco do São Francisco, limpo na hora.', 'Avenida São Francisco, perto do rio', 'Todos os dias, 6h às 12h', -16.63330, -45.06820)
) as shops(n, owner, name, category, description, address, hours, lat, lon);

commit;

select
  (select count(*) from auth.users where raw_app_meta_data ->> 'showcase' = 'true') as accounts,
  (select count(*) from public.publications where id::text like '5eed1000-%') as posts,
  (select count(*) from public.request_responses r where r.request_id::text like '5eed1000-%') as replies,
  (select count(*) from public.notifications n where n.entity_id::text like '5eed1000-%') as notifications,
  (select count(*) from public.businesses where id::text like '5eed2000-%') as businesses;
