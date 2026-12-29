const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

type GoogleVolume = {
  id: string;
  volumeInfo?: { title?: string; authors?: string[]; publishedDate?: string; description?: string; categories?: string[]; imageLinks?: { thumbnail?: string }; previewLink?: string; infoLink?: string; industryIdentifiers?: { type: string; identifier: string }[] };
  accessInfo?: { viewability?: string; publicDomain?: boolean; webReaderLink?: string; epub?: { isAvailable?: boolean }; pdf?: { isAvailable?: boolean } };
};

Deno.serve(async (request) => {
  const allowedOrigin = Deno.env.get('NEXUS_ALLOWED_ORIGIN') || '*';
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors(allowedOrigin) });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors(allowedOrigin) });
  const apiKey = Deno.env.get('GOOGLE_BOOKS_API_KEY');
  if (!apiKey) return Response.json({ error: 'Google Books is not configured.' }, { status: 503, headers: cors(allowedOrigin) });
  try {
    const body = await request.json();
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 240) : '';
    if (!query) return Response.json({ books: [] }, { headers: cors(allowedOrigin) });
    const orderBy = body.sort === 'newest' ? 'newest' : 'relevance';
    const url = new URL('https://www.googleapis.com/books/v1/volumes');
    url.searchParams.set('q', query); url.searchParams.set('maxResults', '24'); url.searchParams.set('printType', 'books'); url.searchParams.set('orderBy', orderBy); url.searchParams.set('key', apiKey);
    const upstream = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
    if (!upstream.ok) return Response.json({ error: 'Google Books did not return a result.' }, { status: upstream.status, headers: cors(allowedOrigin) });
    const payload = await upstream.json() as { items?: GoogleVolume[] };
    const books = (payload.items || []).map((item) => {
      const info = item.volumeInfo || {}; const access = item.accessInfo || {}; const preview = access.webReaderLink || info.previewLink;
      const hasFullText = access.publicDomain || access.viewability === 'ALL_PAGES';
      const year = Number(info.publishedDate?.slice(0, 4)) || undefined;
      return {
        id: `google:${item.id}`, title: info.title || 'Untitled', authors: info.authors || [], year,
        cover: info.imageLinks?.thumbnail?.replace(/^http:/, 'https:'), subjects: info.categories || [],
        source: 'Google Books', sourceId: item.id, description: info.description,
        access: access.publicDomain ? 'Public text' : hasFullText ? 'Full text on provider' : preview ? 'Preview or publisher access' : 'Catalog only',
        readUrl: hasFullText ? preview : undefined, previewUrl: preview, infoUrl: info.infoLink || `https://books.google.com/books?id=${encodeURIComponent(item.id)}`,
        isbn: info.industryIdentifiers?.find((identifier) => identifier.type === 'ISBN_13')?.identifier,
      };
    });
    return Response.json({ books }, { headers: { ...cors(allowedOrigin), 'Cache-Control': 'private, max-age=60' } });
  } catch {
    return Response.json({ error: 'The catalog request could not be completed.' }, { status: 400, headers: cors(allowedOrigin) });
  }
});
