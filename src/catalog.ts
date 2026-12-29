export type Access = 'Public text' | 'Full text on provider' | 'Borrow / access varies' | 'Preview or publisher access' | 'Catalog only';
export type Book = {
  id: string;
  title: string;
  authors: string[];
  cover?: string;
  year?: number;
  subjects?: string[];
  source: string;
  sourceId: string;
  description?: string;
  access: Access;
  readUrl?: string;
  previewUrl?: string;
  infoUrl: string;
  isbn?: string;
  format?: 'ebook' | 'audio' | 'manga';
  local?: boolean;
};

type OLDoc = { key?: string; title?: string; author_name?: string[]; first_publish_year?: number; cover_i?: number; subject?: string[]; ebook_access?: string; ia?: string[]; isbn?: string[]; public_scan_b?: boolean; has_fulltext?: boolean };
type IADoc = { identifier?: string; title?: string; creator?: string | string[]; year?: number; date?: string; mediatype?: string; description?: string; subject?: string | string[]; collection?: string[] };

export const quickCategories = ['All stories', 'Fiction', 'Romance', 'Fantasy', 'Mystery', 'Horror', 'Science fiction', 'Biography', 'History', 'Psychology', 'Business', 'Technology', 'Poetry', 'Comics & manga'];
const catalogCache = new Map<string, { expiresAt: number; value: { books: Book[]; failures: number; total: number } }>();

export const curated: Book[] = [
  { id: 'gutenberg-1342', title: 'Pride and Prejudice', authors: ['Jane Austen'], year: 1813, cover: 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '1342', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/1342', subjects: ['Romance', 'Fiction'] },
  { id: 'gutenberg-17396', title: 'The Secret Garden', authors: ['Frances Hodgson Burnett'], year: 1911, cover: 'https://www.gutenberg.org/cache/epub/17396/pg17396.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '17396', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/17396/pg17396-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/17396', subjects: ['Fiction', 'Children'] },
  { id: 'gutenberg-11', title: 'Alice’s Adventures in Wonderland', authors: ['Lewis Carroll'], year: 1865, cover: 'https://www.gutenberg.org/cache/epub/11/pg11.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '11', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/11/pg11-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/11', subjects: ['Fantasy', 'Fiction'] },
  { id: 'gutenberg-1661', title: 'The Adventures of Sherlock Holmes', authors: ['Arthur Conan Doyle'], year: 1892, cover: 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '1661', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/1661/pg1661-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/1661', subjects: ['Mystery', 'Fiction'] },
  { id: 'gutenberg-84', title: 'Frankenstein', authors: ['Mary Wollstonecraft Shelley'], year: 1818, cover: 'https://www.gutenberg.org/cache/epub/84/pg84.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '84', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/84/pg84-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/84', subjects: ['Horror', 'Science fiction'] },
  { id: 'gutenberg-2701', title: 'Moby-Dick', authors: ['Herman Melville'], year: 1851, cover: 'https://www.gutenberg.org/cache/epub/2701/pg2701.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '2701', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/2701/pg2701-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/2701', subjects: ['Adventure', 'Fiction'] },
  { id: 'gutenberg-174', title: 'The Picture of Dorian Gray', authors: ['Oscar Wilde'], year: 1890, cover: 'https://www.gutenberg.org/cache/epub/174/pg174.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '174', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/174/pg174-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/174', subjects: ['Fiction', 'Philosophy'] },
  { id: 'gutenberg-37106', title: 'Little Women', authors: ['Louisa May Alcott'], year: 1868, cover: 'https://www.gutenberg.org/cache/epub/37106/pg37106.cover.medium.jpg', source: 'Project Gutenberg', sourceId: '37106', access: 'Public text', readUrl: 'https://www.gutenberg.org/cache/epub/37106/pg37106-images.html', infoUrl: 'https://www.gutenberg.org/ebooks/37106', subjects: ['Fiction', 'Family'] },
];

const clean = (value: unknown): string => typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
export const normalizeKey = (title: string, authors: string[] = []) => `${clean(title).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}:${clean(authors[0] || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}`;

export function fromOpenLibrary(doc: OLDoc): Book | null {
  if (!doc.title) return null;
  const authors = doc.author_name?.filter(Boolean) ?? [];
  const iaId = doc.ia?.[0];
  const isPublicText = (doc.ebook_access === 'public' || doc.public_scan_b === true) && Boolean(iaId);
  return {
    id: `ol:${doc.key || normalizeKey(doc.title, authors)}`, title: clean(doc.title), authors,
    cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : undefined,
    year: doc.first_publish_year, subjects: doc.subject?.slice(0, 5), source: 'Open Library', sourceId: doc.key || '',
    access: isPublicText ? 'Public text' : doc.ebook_access === 'borrowable' ? 'Borrow / access varies' : 'Catalog only',
    readUrl: isPublicText && iaId ? `https://archive.org/details/${encodeURIComponent(iaId)}` : undefined,
    previewUrl: doc.ebook_access === 'borrowable' && iaId ? `https://archive.org/details/${encodeURIComponent(iaId)}` : undefined,
    infoUrl: doc.key ? `https://openlibrary.org${doc.key}` : 'https://openlibrary.org', isbn: doc.isbn?.[0],
  };
}

function fromArchive(doc: IADoc): Book | null {
  if (!doc.identifier || !doc.title) return null;
  const authors = Array.isArray(doc.creator) ? doc.creator : doc.creator ? [doc.creator] : [];
  const subjects = Array.isArray(doc.subject) ? doc.subject : doc.subject ? [doc.subject] : [];
  return { id: `ia:${doc.identifier}`, title: clean(doc.title), authors: authors.map(clean).filter(Boolean),
    cover: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`, year: Number(String(doc.year || doc.date || '').slice(0, 4)) || undefined,
    subjects: subjects.map(clean).slice(0, 5), source: 'Internet Archive', sourceId: doc.identifier,
    access: 'Catalog only', infoUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}` };
}

const fetchJson = async <T,>(url: string, signal?: AbortSignal): Promise<T> => {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Catalog returned ${response.status}`);
  return response.json() as Promise<T>;
};

export async function searchBooks(query: string, opts: { page?: number; signal?: AbortSignal; sort?: 'relevance' | 'newest'; googleBooks?: (query: string) => Promise<Book[]> } = {}) {
  const q = query.trim() || 'classic literature';
  const page = Math.max(1, opts.page || 1);
  const cacheKey = `${q.toLocaleLowerCase()}|${page}|${opts.sort || 'relevance'}|${Boolean(opts.googleBooks)}`;
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const offset = (page - 1) * 18;
  const sort = opts.sort === 'newest' ? '&sort=new' : '';
  const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=18&offset=${offset}&fields=key,title,author_name,first_publish_year,cover_i,subject,ebook_access,ia,isbn,public_scan_b,has_fulltext${sort}`;
  const iaQuery = `${q} AND mediatype:texts`;
  const iaUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(iaQuery)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&fl[]=date&fl[]=mediatype&fl[]=subject&rows=12&page=${page}&output=json`;
  const olPromise = fetchJson<{ docs?: OLDoc[]; numFound?: number }>(olUrl, opts.signal);
  const iaPromise = fetchJson<{ response?: { docs?: IADoc[]; numFound?: number } }>(iaUrl, opts.signal);
  const googlePromise = opts.googleBooks?.(q);
  const [settled, googleSettled] = await Promise.all([
    Promise.allSettled([olPromise, iaPromise]),
    googlePromise ? Promise.allSettled([googlePromise]) : Promise.resolve(null),
  ]);
  const results: Book[] = [];
  let failures = 0;
  if (settled[0].status === 'fulfilled') results.push(...(settled[0].value.docs || []).map(fromOpenLibrary).filter((b): b is Book => Boolean(b)));
  else failures++;
  if (settled[1].status === 'fulfilled') results.push(...(settled[1].value.response?.docs || []).map(fromArchive).filter((b): b is Book => Boolean(b)));
  else failures++;
  if (googleSettled) {
    if (googleSettled[0].status === 'fulfilled') results.push(...googleSettled[0].value);
    else failures++;
  }
  const unique = new Map<string, Book>();
  for (const book of results) {
    const key = normalizeKey(book.title, book.authors);
    const previous = unique.get(key);
    if (!previous || previous.access === 'Catalog only' && book.access !== 'Catalog only') unique.set(key, book);
  }
  const value = { books: [...unique.values()], failures, total: settled[0].status === 'fulfilled' ? settled[0].value.numFound || 0 : 0 };
  if (catalogCache.size > 180) catalogCache.clear();
  catalogCache.set(cacheKey, { value, expiresAt: Date.now() + 90_000 });
  return value;
}

type LVSection = { id?: string; title?: string; listen_url?: string; file_name?: string; section_number?: string | number };
type LVBook = { id: string; title: string; authors?: { first_name?: string; last_name?: string }[]; coverart_thumbnail?: string; url_librivox?: string; url_zip_file?: string; totaltime?: string; sections?: LVSection[] };
export async function searchAudiobooks(query = '', signal?: AbortSignal): Promise<LVBook[]> {
  // LibriVox does not send CORS headers. Its documented JSONP mode lets the
  // public browser app query the catalog without an API key or an unsafe proxy.
  const callback = `nexusLibriVox_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const params = new URLSearchParams({ format: 'jsonp', callback, extended: '1', coverart: '1', limit: '24' });
  if (query.trim()) params.set('title', query.trim());
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const finish = (error?: Error, books: LVBook[] = []) => {
      if (settled) return;
      settled = true;
      delete (window as unknown as Record<string, unknown>)[callback];
      script.remove();
      signal?.removeEventListener('abort', abort);
      if (error) reject(error); else resolve(books);
    };
    const abort = () => finish(new DOMException('The operation was aborted.', 'AbortError'));
    (window as unknown as Record<string, unknown>)[callback] = (data: { books?: LVBook[] }) => finish(undefined, data.books || []);
    script.onerror = () => finish(new Error('LibriVox could not be reached. Please try again.'));
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    script.src = `https://librivox.org/api/feed/audiobooks/?${params}`;
    document.head.append(script);
  });
}
export type AudioBook = LVBook;

export function getGutenbergTextUrl(id: string) { return `https://www.gutenberg.org/cache/epub/${encodeURIComponent(id)}/pg${encodeURIComponent(id)}.txt.utf8`; }
export async function getGutenbergText(id: string, signal?: AbortSignal) {
  const response = await fetch(getGutenbergTextUrl(id), { signal });
  if (!response.ok) throw new Error('This Gutenberg text could not be loaded.');
  let text = await response.text();
  const start = text.search(/\*\*\* START OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
  const end = text.search(/\*\*\* END OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (start >= 0) text = text.slice(start).replace(/^.*?\*\*\*\s*/s, '');
  if (end >= 0) text = text.slice(0, text.search(/\*\*\* END OF (THE|THIS) PROJECT GUTENBERG EBOOK/i));
  return text.trim();
}

