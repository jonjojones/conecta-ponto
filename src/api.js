import { toEditRpc } from './postEdit.js';
import { DEFAULT_MUNICIPALITY_ID, POST_LIFE_DAYS, addDays, categoryById, demoPosts, expandSearchTerms, kinds, matchesSearch, normalizeCpf, normalize, normalizeWhatsApp, parsePrice, reportReasons, takesPrice, takesRide, tidyDestination } from './data.js';
import { toBusinessRpc } from './business.js';
import { blobToDataUrl, shrinkPhoto } from './photos.js';
import { readLocalValue, writeLocalValue } from './storage.js';
import { configurationError, supabase } from './supabase.js';

// 'live' talks to Supabase; 'demo' keeps fictional data in this browser; 'broken' means a
// production build without Supabase settings.
export const mode = supabase ? 'live' : configurationError ? 'broken' : 'demo';

const postColumns = 'id,title,description,category,type,location,created_at,expires_at,edited_at,author_id,status,contact_whatsapp,price,request_status,photos,ride_date,ride_destination,ride_seats';
const PHOTO_BUCKET = 'post-photos';
const businessColumns = 'id,owner_id,name,category,description,address,hours,phone,phone_is_whatsapp,lat,lon,status,review_note,created_at,updated_at';
const daysFromNow = days => new Date(Date.now() + days * 86400000).toISOString();
// When a trip's day ends in Ponto Chique (Brazil has kept UTC-3 all year since 2019).
const rideEnds = date => new Date(`${addDays(date, 1)}T00:00:00-03:00`).toISOString();

function toInsert(input) {
  const kind = kinds[input.kind];
  const contact = input.whatsapp.trim() ? normalizeWhatsApp(input.whatsapp) : null;
  const price = takesPrice(input.kind, input.category) && input.price.trim() ? parsePrice(input.price) : null;
  return {
    type: kind.type,
    category: input.kind === 'aviso' ? 'avisos' : input.category,
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    contact_whatsapp: contact,
    price,
    ...toRide(input)
  };
}

// The trip of a carona post; other posts have none.
function toRide(input) {
  if (!takesRide(input.kind, input.category)) return {};
  return {
    ride_date: input.rideDate,
    ride_destination: tidyDestination(input.rideDestination),
    ride_seats: input.rideSeats ? Number(input.rideSeats) : null
  };
}

const live = {
  getSession: async () => {
    const { data, error } = await supabase.auth.getSession();
    return { data: data?.session ? userFrom(data.session) : null, error };
  },
  onSessionChange: callback => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session ? userFrom(session) : null));
    return () => data.subscription.unsubscribe();
  },
  signIn: path => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${path}` } }),
  signOut: () => supabase.auth.signOut(),

  listPosts: ({ category, search, rideDestination, offset = 0, limit = 20 }) => supabase.rpc('mural_posts', {
    p_search_terms: expandSearchTerms(search),
    p_category: category || null,
    p_municipality_id: DEFAULT_MUNICIPALITY_ID,
    p_offset: offset,
    p_limit: limit,
    p_ride_destination: rideDestination || null
  }),
  // The places people are travelling to now, most trips first, for the chips in Caronas.
  rideDestinations: () => supabase.rpc('ride_destinations', { p_municipality_id: DEFAULT_MUNICIPALITY_ID }),
  getPost: async id => {
    const result = await supabase.from('publications').select(postColumns)
      .eq('id', id).eq('municipality_id', DEFAULT_MUNICIPALITY_ID).maybeSingle();
    // A malformed id in a shared link is "not found", not an error.
    return result.error?.code === '22P02' ? { data: null, error: null } : result;
  },
  // Photos go up first; the post is created; then the photos are attached to it. If the post
  // cannot be created, the uploaded photos are deleted again.
  createPost: async (input, user) => {
    const paths = [];
    for (const photo of input.photos || []) {
      const path = `${user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from(PHOTO_BUCKET)
        .upload(path, photo.blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
      if (error) {
        if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths);
        return { data: null, error: { code: 'photo-upload', message: error.message } };
      }
      paths.push(path);
    }
    const { data: id, error } = await live.insertPost(input, user);
    if (error) {
      if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths);
      return { data: null, error };
    }
    if (paths.length) {
      const attached = await supabase.rpc('set_post_photos', { p_post_id: id, p_paths: paths });
      if (attached.error) return { data: id, error: null, photosFailed: true };
    }
    return { data: id, error: null };
  },
  insertPost: async (input, user) => {
    const { ride_date, ride_destination, ride_seats, ...post } = toInsert(input);
    if (post.type === 'pedido') {
      const { data, error } = await supabase.rpc('create_community_request_v2', {
        p_title: post.title,
        p_description: post.description,
        p_category: post.category,
        p_municipality_id: DEFAULT_MUNICIPALITY_ID,
        p_location: post.location,
        p_urgency: 'normal',
        p_budget: null,
        p_preferred_at: null,
        p_expiration_days: POST_LIFE_DAYS,
        p_preferred_contact: post.contact_whatsapp ? 'whatsapp' : 'responses',
        p_contact_whatsapp: post.contact_whatsapp
      });
      if (error || !ride_date) return { data, error };
      // A request is created without its trip; the trip is added right after. If that fails,
      // the half-made post is closed so a ride without a date never sits on the mural.
      const ride = await supabase.rpc('set_post_ride', { p_post_id: data, p_date: ride_date, p_destination: ride_destination, p_seats: ride_seats });
      if (ride.error) {
        await supabase.rpc('close_post', { p_post_id: data });
        return { data: null, error: ride.error };
      }
      return { data, error: null };
    }
    const { data, error } = await supabase.from('publications')
      .insert({ ...post, ...(ride_date ? { ride_date, ride_destination, ride_seats } : {}), author_id: user.id }).select('id').single();
    return { data: data?.id, error };
  },
  closePost: id => supabase.rpc('close_post', { p_post_id: id }),
  editPost: (post, form) => supabase.rpc('edit_post', toEditRpc(post, form)),
  renewPost: id => supabase.rpc('renew_post', { p_post_id: id }),
  photoUrl: path => supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl,

  reportPost: (id, reason, note) => supabase.rpc('report_post', { p_post_id: id, p_reason: reason, p_note: note.trim() }),
  isModerator: () => supabase.rpc('is_moderator'),
  moderationQueue: () => supabase.rpc('moderation_queue'),
  moderatePost: async (id, action) => {
    const result = await supabase.rpc('moderate_post', { p_post_id: id, p_action: action });
    if (!result.error && action === 'remove') await live.deleteRemovedPhotos();
    return result;
  },
  listBusinesses: () => supabase.from('businesses').select(businessColumns).eq('status', 'active').order('name').limit(500),
  listMyBusinesses: user => supabase.from('businesses').select(businessColumns).eq('owner_id', user.id).neq('status', 'removed').order('created_at', { ascending: false }),
  getMyBusiness: (id, user) => supabase.from('businesses').select(businessColumns).eq('id', id).eq('owner_id', user.id).maybeSingle(),
  saveBusiness: (form, id) => supabase.rpc('save_business', toBusinessRpc(form, id)),
  removeMyBusiness: id => supabase.rpc('remove_my_business', { p_id: id }),
  businessQueue: () => supabase.rpc('business_queue'),
  moderateBusiness: (id, action, note = '') => supabase.rpc('moderate_business', { p_id: id, p_action: action, p_note: note.trim() }),
  // Removed posts' photos are queued in the database; only the Storage API can delete the
  // files, so a moderator's browser does it. Whatever fails stays queued for the next try.
  deleteRemovedPhotos: async () => {
    const { data: paths, error } = await supabase.rpc('photos_to_delete');
    if (error || !paths?.length) return { error };
    const removed = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    return { error: removed.error };
  },
  listMyPosts: user => supabase.from('publications').select(postColumns)
    .eq('author_id', user.id).eq('municipality_id', DEFAULT_MUNICIPALITY_ID)
    .order('created_at', { ascending: false }).limit(50),

  listReplies: postId => supabase.from('request_responses')
    .select('id,request_id,message,contact_whatsapp,created_at,status')
    .eq('request_id', postId).eq('status', 'active').order('created_at', { ascending: true }),
  replyCount: postId => supabase.rpc('get_request_response_count', { p_request_id: postId }),
  hasReplied: postId => supabase.rpc('has_responded_to_request', { p_request_id: postId }),
  replyToPost: (postId, message, whatsapp) => supabase.rpc('create_community_request_response', {
    p_request_id: postId,
    p_message: message.trim(),
    p_contact_whatsapp: whatsapp.trim() ? normalizeWhatsApp(whatsapp) : null
  }),
  withdrawReply: id => supabase.rpc('withdraw_community_request_response', { p_response_id: id }),
  listMyReplies: () => supabase.rpc('get_my_community_responses'),

  listNotifications: () => supabase.from('notifications')
    .select('id,notification_type,entity_id,title,message,created_at,read_at')
    .order('created_at', { ascending: false }).limit(50),
  unreadCount: async () => {
    const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
    return { data: count || 0, error };
  },
  markRead: id => supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id),
  markAllRead: () => supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null),

  hasCpf: () => supabase.rpc('has_registered_cpf'),
  // register_cpf answers with a status (so failed attempts can be counted); the app keeps
  // using the error codes it already understands.
  registerCpf: async cpf => {
    const { data, error } = await supabase.rpc('register_cpf', { p_cpf: cpf });
    // null: the database is still on the version that returned nothing and raised errors.
    if (error || data === 'registered' || data == null) return { data: null, error };
    const code = { already_registered: 'CPF02', taken: 'CPF03', invalid: '22023', too_many_attempts: 'RATE1' }[data] || 'unknown';
    return { data: null, error: { code, message: data } };
  }
};

function userFrom(session) {
  const meta = session.user.user_metadata || {};
  return { id: session.user.id, name: meta.full_name || meta.name || '', email: session.user.email || '' };
}

// Demo: the visitor is always signed in as a fictional neighbour. Nothing leaves the browser,
// and the CPF itself is never stored, only the fact that one was confirmed.
const DEMO_KEY = 'conecta-mural-demo';
const DEMO_USER = { id: 'demo-voce', name: 'Você (demonstração)', email: '' };
const seeds = demoPosts().map(post => ({
  ...post,
  status: 'active',
  author_id: 'demo-vizinho',
  photos: [],
  expires_at: new Date(Date.parse(post.created_at) + POST_LIFE_DAYS * 86400000).toISOString()
}));

function loadDemo() {
  const stored = readLocalValue(DEMO_KEY);
  try {
    const data = stored.value ? JSON.parse(stored.value) : {};
    return {
      posts: Array.isArray(data.posts) ? data.posts : [],
      replies: Array.isArray(data.replies) ? data.replies : [],
      reports: Array.isArray(data.reports) ? data.reports : [],
      removed: Array.isArray(data.removed) ? data.removed : [],
      businesses: Array.isArray(data.businesses) ? data.businesses : [],
      cpf: data.cpf === true
    };
  } catch {
    return { posts: [], replies: [], reports: [], removed: [], businesses: [], cpf: false };
  }
}

function saveDemo(state) {
  const { error } = writeLocalValue(DEMO_KEY, JSON.stringify(state));
  return error ? { code: 'demo-storage', message: 'Não foi possível salvar neste aparelho.' } : null;
}

const ok = data => Promise.resolve({ data, error: null });
const fail = (code, message) => Promise.resolve({ data: null, error: { code, message } });

function demoAll() {
  const state = loadDemo();
  return [...state.posts, ...seeds].map(post => state.removed.includes(post.id) ? { ...post, status: 'removed' } : post);
}

const onMural = post => post.status === 'active'
  && (!post.expires_at || post.expires_at > new Date().toISOString())
  && (post.type !== 'pedido' || ['open', 'in_progress'].includes(post.request_status));

const demo = {
  getSession: () => ok(DEMO_USER),
  onSessionChange: () => () => {},
  signIn: () => ok(null),
  signOut: () => ok(null),

  listPosts: ({ category, search, rideDestination, offset = 0, limit = 20 }) => ok(demoAll()
    .filter(post => onMural(post) && (!category || post.category === category) && matchesSearch(post, search)
      && (!rideDestination || normalize(post.ride_destination || '') === normalize(rideDestination.trim())))
    .sort((left, right) => (category === 'caronas' && (left.ride_date || '9') !== (right.ride_date || '9')
      ? (left.ride_date || '9').localeCompare(right.ride_date || '9')
      : right.created_at.localeCompare(left.created_at)))
    .slice(offset, offset + limit)),
  rideDestinations: () => {
    const counts = new Map();
    for (const post of demoAll()) {
      if (!onMural(post) || post.category !== 'caronas' || !post.ride_destination) continue;
      const key = normalize(post.ride_destination);
      counts.set(key, { destination: counts.get(key)?.destination || post.ride_destination, rides: (counts.get(key)?.rides || 0) + 1 });
    }
    return ok([...counts.values()].sort((left, right) => right.rides - left.rides || left.destination.localeCompare(right.destination)).slice(0, 8));
  },
  getPost: id => ok(demoAll().find(post => post.id === id) || null),
  createPost: async input => {
    const state = loadDemo();
    if (!state.cpf) return fail('CPF01', 'CPF required');
    const fields = toInsert(input);
    // Demo photos are kept small, inside this browser's storage.
    const photos = [];
    for (const photo of input.photos || []) photos.push(await blobToDataUrl((await shrinkPhoto(photo.blob, { maxSide: 480, quality: 0.7 })).blob));
    // Keep only whether a number was given; the number itself is not stored in the demo.
    const post = { ...fields, contact_whatsapp: fields.contact_whatsapp ? 'demo' : null, photos, id: `meu-${crypto.randomUUID()}`, author_id: DEMO_USER.id, status: 'active', created_at: new Date().toISOString(), expires_at: fields.ride_date ? rideEnds(fields.ride_date) : daysFromNow(POST_LIFE_DAYS), request_status: kinds[input.kind].type === 'pedido' ? 'open' : null };
    const error = saveDemo({ ...state, posts: [post, ...state.posts] });
    return error ? Promise.resolve({ data: null, error }) : ok(post.id);
  },
  editPost: (post, form) => {
    const state = loadDemo();
    if (!state.cpf) return fail('CPF01', 'CPF required');
    if (!state.posts.some(item => item.id === post.id)) return fail('42501', 'Only your own posts can be edited');
    const rpc = toEditRpc(post, form);
    const changes = { title: rpc.p_title, description: rpc.p_description, location: rpc.p_location, price: rpc.p_price, contact_whatsapp: rpc.p_contact_whatsapp ? 'demo' : null, edited_at: new Date().toISOString(),
      ride_date: rpc.p_ride_date, ride_destination: rpc.p_ride_destination, ride_seats: rpc.p_ride_seats, ...(rpc.p_ride_date ? { expires_at: rideEnds(rpc.p_ride_date) } : {}) };
    const error = saveDemo({ ...state, posts: state.posts.map(item => item.id === post.id ? { ...item, ...changes } : item) });
    return Promise.resolve({ data: null, error });
  },
  closePost: id => {
    const state = loadDemo();
    const error = saveDemo({ ...state, posts: state.posts.map(post => post.id === id ? { ...post, status: 'archived' } : post) });
    return Promise.resolve({ data: null, error });
  },
  renewPost: id => {
    const state = loadDemo();
    const post = state.posts.find(item => item.id === id);
    const expires = post?.ride_date ? rideEnds(post.ride_date) : daysFromNow(POST_LIFE_DAYS);
    const error = saveDemo({ ...state, posts: state.posts.map(post => post.id === id ? { ...post, expires_at: expires, request_status: post.request_status === 'expired' ? 'open' : post.request_status } : post) });
    return Promise.resolve({ data: error ? null : expires, error });
  },
  photoUrl: path => path,

  reportPost: (id, reason, note) => {
    const state = loadDemo();
    if (!state.cpf) return fail('CPF01', 'CPF required');
    if (!reportReasons.some(option => option.id === reason)) return fail('22023', 'Report is invalid');
    if (state.reports.some(report => report.post_id === id)) return ok(null);
    const error = saveDemo({ ...state, reports: [...state.reports, { post_id: id, reason, note: note.trim(), created_at: new Date().toISOString() }] });
    return Promise.resolve({ data: null, error });
  },
  // In the demo you are also the moderator, so the review screen can be tried.
  isModerator: () => ok(true),
  moderationQueue: () => {
    const state = loadDemo();
    const posts = demoAll();
    return ok(state.reports.map(report => {
      const post = posts.find(item => item.id === report.post_id);
      return post && { ...post, report_count: 1, counting_reports: 1, cleared: false, reasons: [report.reason], notes: report.note ? [report.note] : [] };
    }).filter(Boolean));
  },
  moderatePost: (id, action) => {
    const state = loadDemo();
    const error = saveDemo({
      ...state,
      reports: state.reports.filter(report => report.post_id !== id),
      removed: action === 'remove' ? [...new Set([...state.removed, id])] : state.removed
    });
    return Promise.resolve({ data: null, error });
  },
  deleteRemovedPhotos: () => Promise.resolve({ error: null }),
  // Demo businesses stay in this browser; the visitor is also the moderator who approves them.
  listBusinesses: () => ok(loadDemo().businesses.filter(business => business.status === 'active')),
  listMyBusinesses: () => ok(loadDemo().businesses.filter(business => business.status !== 'removed')),
  getMyBusiness: id => ok(loadDemo().businesses.find(business => business.id === id) || null),
  saveBusiness: (form, id) => {
    const state = loadDemo();
    if (!state.cpf) return fail('CPF01', 'A registered CPF is required');
    const rpc = toBusinessRpc(form, id);
    const fields = { name: rpc.p_name, category: rpc.p_category, description: rpc.p_description, address: rpc.p_address, hours: rpc.p_hours,
      phone: rpc.p_phone, phone_is_whatsapp: rpc.p_phone_is_whatsapp, lat: rpc.p_lat, lon: rpc.p_lon, status: 'pending', review_note: '', updated_at: new Date().toISOString() };
    if (!id && state.businesses.filter(business => ['pending', 'active'].includes(business.status)).length >= 3) return fail('RATE1', 'Business limit reached');
    const businesses = id
      ? state.businesses.map(business => business.id === id ? { ...business, ...fields } : business)
      : [{ id: `demo-comercio-${Date.now()}`, owner_id: DEMO_USER.id, created_at: fields.updated_at, ...fields }, ...state.businesses];
    const error = saveDemo({ ...state, businesses });
    return Promise.resolve({ data: id || businesses[0].id, error });
  },
  removeMyBusiness: id => {
    const state = loadDemo();
    return Promise.resolve({ data: null, error: saveDemo({ ...state, businesses: state.businesses.map(business => business.id === id ? { ...business, status: 'removed' } : business) }) });
  },
  businessQueue: () => ok(loadDemo().businesses.filter(business => business.status === 'pending')),
  moderateBusiness: (id, action, note = '') => {
    const state = loadDemo();
    const status = { approve: 'active', reject: 'rejected', remove: 'removed' }[action];
    return Promise.resolve({ data: null, error: saveDemo({ ...state, businesses: state.businesses.map(business => business.id === id ? { ...business, status, review_note: note.trim() } : business) }) });
  },
  listMyPosts: () => ok(demoAll().filter(post => post.author_id === DEMO_USER.id)),

  listReplies: postId => ok(loadDemo().replies.filter(reply => reply.request_id === postId && reply.status === 'active')),
  replyCount: postId => ok(loadDemo().replies.filter(reply => reply.request_id === postId && reply.status === 'active').length),
  hasReplied: postId => ok(loadDemo().replies.some(reply => reply.request_id === postId && reply.status === 'active')),
  replyToPost: (postId, message) => {
    const state = loadDemo();
    if (!state.cpf) return fail('CPF01', 'CPF required');
    // The WhatsApp number typed in the demo is not kept.
    const reply = { id: `resposta-${crypto.randomUUID()}`, request_id: postId, message: message.trim(), contact_whatsapp: null, created_at: new Date().toISOString(), status: 'active' };
    const error = saveDemo({ ...state, replies: [...state.replies, reply] });
    return error ? Promise.resolve({ data: null, error }) : ok(reply.id);
  },
  withdrawReply: id => {
    const state = loadDemo();
    const error = saveDemo({ ...state, replies: state.replies.map(reply => reply.id === id ? { ...reply, status: 'withdrawn' } : reply) });
    return Promise.resolve({ data: null, error });
  },
  listMyReplies: () => {
    const posts = demoAll();
    return ok(loadDemo().replies.map(reply => ({
      response_id: reply.id,
      request_id: reply.request_id,
      request_title: posts.find(post => post.id === reply.request_id)?.title || 'Publicação removida',
      message: reply.message,
      response_status: reply.status,
      created_at: reply.created_at
    })).reverse());
  },

  listNotifications: () => ok([]),
  unreadCount: () => ok(0),
  markRead: () => ok(null),
  markAllRead: () => ok(null),

  hasCpf: () => ok(loadDemo().cpf),
  registerCpf: cpf => {
    if (!normalizeCpf(cpf)) return fail('22023', 'CPF is invalid');
    const state = loadDemo();
    const error = saveDemo({ ...state, cpf: true });
    return Promise.resolve({ data: null, error });
  }
};

const broken = new Proxy({}, { get: () => () => fail('config', 'Supabase is not configured') });

export const api = mode === 'live' ? live : mode === 'demo' ? demo : broken;

export function isDemoContact(value) {
  return mode === 'demo' && value === 'demo';
}

export function categoryName(id) {
  return categoryById(id)?.name || 'Mural';
}
