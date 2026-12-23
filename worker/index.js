import { escapeHtml, shareMeta } from '../src/shareMeta.js';

// Runs only for /p/... addresses (see run_worker_first in wrangler.jsonc); every other request is
// served straight from the static files. For a post link it serves the same app page, with the
// post's title, price, description and photo in the <meta> tags, so a link shared on WhatsApp shows
// a preview of that post instead of the generic card. Anything unexpected falls back to the
// unchanged page: the app itself never depends on this.

const POST_PATH = /^\/p\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;
const POST_FIELDS = 'id,title,description,category,type,location,price,photos,ride_date,ride_destination,ride_seats';

async function loadPost(id, env) {
  // The public (anon) key, as in the app: the database only returns posts that are on the mural.
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/publications?id=eq.${id}&select=${POST_FIELDS}&limit=1`, {
    // A publishable key goes in the apikey header only (it is not a JWT).
    headers: { apikey: env.SUPABASE_ANON_KEY },
    // A few minutes of caching spares the database when a link is shared in a busy group.
    cf: { cacheTtl: 120, cacheEverything: true },
    signal: AbortSignal.timeout(2000)
  });
  if (!response.ok) return null;
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] || null : null;
}

const setContent = value => ({ element: element => element.setAttribute('content', value) });

export default {
  async fetch(request, env) {
    const page = await env.ASSETS.fetch(request);
    const url = new URL(request.url);
    const match = url.pathname.match(POST_PATH);
    if (!match || request.method !== 'GET' || page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;

    let post = null;
    try { post = await loadPost(match[1].toLowerCase(), env); } catch { post = null; }
    if (!post) return page;

    const meta = shareMeta(post, {
      origin: url.origin,
      photoUrl: path => `${env.SUPABASE_URL}/storage/v1/object/public/post-photos/${path.split('/').map(encodeURIComponent).join('/')}`
    });
    const extra = [
      `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<link rel="canonical" href="${escapeHtml(meta.url)}" />`
    ].join('');

    const rewritten = new HTMLRewriter()
      .on('title', { element: element => element.setInnerContent(`${meta.title} — Conecta Ponto`) })
      .on('meta[name="description"]', setContent(meta.description))
      .on('meta[property="og:title"]', setContent(meta.title))
      .on('meta[property="og:description"]', setContent(meta.description))
      .on('meta[property="og:image"]', setContent(meta.image))
      .on('meta[property="og:image:alt"]', setContent(meta.imageAlt))
      .on('meta[property="og:image:width"]', meta.imageSize ? setContent(String(meta.imageSize.width)) : { element: element => element.remove() })
      .on('meta[property="og:image:height"]', meta.imageSize ? setContent(String(meta.imageSize.height)) : { element: element => element.remove() })
      .on('head', { element: element => element.append(extra, { html: true }) })
      .transform(page);

    // Each post page now differs from the plain app page, so it must not reuse that page's
    // validators; browsers fetch it again instead of trusting a stale copy.
    const headers = new Headers(rewritten.headers);
    headers.delete('etag');
    headers.delete('last-modified');
    headers.set('cache-control', 'public, max-age=0, must-revalidate');
    return new Response(rewritten.body, { status: 200, headers });
  }
};
