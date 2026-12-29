import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AudioLines, BookOpen, Bookmark, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Clock3, Compass, Download, Headphones, Heart, LibraryBig, ListFilter, LogIn,
  LogOut, Menu, Moon, MoreHorizontal, Pause, Play, Plus, Search, Settings2, Sparkles, Star,
  Sun, Timer, Upload, UserRound, X, Check, SkipBack, SkipForward, BookCopy,
  ChartNoAxesCombined,
} from 'lucide-react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { curated, quickCategories, searchAudiobooks, searchBooks, type AudioBook, type Book } from './catalog';
import { loadLibrary, persistLibrary, updateProgress, upsertBook, type ShelfEntry, type ShelfStatus } from './library';
import { saveLocalFile, loadLocalFile, removeLocalFile } from './localFiles';
const Reader = lazy(() => import('./Reader'));

type Page = 'Home' | 'Discover' | 'New releases' | 'Audiobooks' | 'Manga & comics' | 'My library' | 'Reading stats' | 'Settings';
type Theme = 'dark' | 'light';
const nav: { label: Page; icon: typeof BookOpen }[] = [
  { label: 'Home', icon: BookOpen }, { label: 'Discover', icon: Compass }, { label: 'New releases', icon: Sparkles },
  { label: 'Audiobooks', icon: Headphones }, { label: 'Manga & comics', icon: BookCopy },
  { label: 'My library', icon: LibraryBig }, { label: 'Reading stats', icon: ChartNoAxesCombined },
];
const coverTints = ['#be7253', '#607f6e', '#d2aa6b', '#637590', '#946e88', '#8d624f', '#567c86', '#819162'];
const coverStamps = ['✳', '✦', '◌', '✧', '❋', '✺', '◒', '❈'];
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const googleBooksEnabled = import.meta.env.VITE_GOOGLE_BOOKS_ENABLED === 'true';
const supabase: SupabaseClient | null = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

function dateLabel(year?: number) { return year ? String(year) : 'Date unknown'; }
function safeDescription(text?: string) { return text?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || 'A story waiting to be discovered. Open the source to check its edition, reading options, and availability.'; }
function Cover({ book, className = '' }: { book: Book; className?: string }) {
  const tint = coverTints[Math.abs([...book.id].reduce((n, c) => n + c.charCodeAt(0), 0)) % coverTints.length];
  return <div className={`cover ${className}`} style={{ '--cover-tint': tint } as React.CSSProperties}>
    {book.cover ? <img src={book.cover} alt={`Cover of ${book.title}`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : null}
    <span className="cover-stamp">{coverStamps[Math.abs(book.title.length + (book.year || 0)) % coverStamps.length]}</span>
    <span className="cover-title">{book.title}</span><span className="cover-author">{book.authors[0] || book.source}</span>
  </div>;
}
function AccessPill({ access }: { access: Book['access'] }) {
  return <span className={`access-pill ${access === 'Public text' ? 'is-public' : access === 'Borrow / access varies' ? 'is-borrow' : ''}`}><span />{access}</span>;
}

function AuthDialog({ onClose, session, onSession }: { onClose: () => void; session: string | null; onSession: (email: string | null) => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage('');
    const result = mode === 'login' ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (result.error) setMessage(result.error.message);
    else if (result.data.user && result.data.session) { onSession(result.data.user.email || email); onClose(); }
    else setMessage('Check your email to confirm your account, then sign in.');
  }
  async function signOut() { await supabase?.auth.signOut(); onSession(null); onClose(); }
  return <div className="veil" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="dialog auth-dialog">
    <button className="close-button" onClick={onClose} aria-label="Close"><X size={19} /></button>
    <div className="dialog-mark"><UserRound size={20} /></div><p className="eyebrow">YOUR NEXUS ACCOUNT</p>
    {session ? <><h2>Good to see you.</h2><p className="dialog-copy">Signed in as {session}. Your cloud library uses the access policies in your Supabase project.</p><button className="button quiet wide" onClick={signOut}><LogOut size={16} /> Sign out</button></> : <>
      <h2>Your books, everywhere.</h2><p className="dialog-copy">Create an account to sync your shelf and progress across devices.</p>
      <div className="switcher"><button className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Sign in</button><button className={mode === 'signup' ? 'selected' : ''} onClick={() => setMode('signup')}>Create account</button></div>
      <form className="auth-form" onSubmit={submit}><label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>{message && <p className="form-message">{message}</p>}<button className="button primary wide" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'} <ChevronRight size={16} /></button></form>
    </>}
  </section></div>;
}

function BookDialog({ book, saved, onClose, onToggle, onRead }: { book: Book; saved: boolean; onClose: () => void; onToggle: () => void; onRead: () => void }) {
  return <div className="veil" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="dialog book-dialog">
    <button className="close-button" onClick={onClose} aria-label="Close"><X size={19} /></button>
    <div className="book-dialog-grid"><Cover book={book} className="dialog-cover" /><div className="book-detail">
      <p className="eyebrow">{book.source.toUpperCase()} · {dateLabel(book.year)}</p><h2>{book.title}</h2><p className="byline">{book.authors.join(', ') || 'Unknown author'}</p>
      <AccessPill access={book.access} /><p className="description">{safeDescription(book.description)}</p>
      <div className="detail-tags">{book.subjects?.slice(0, 5).map((subject) => <span key={subject}>{subject}</span>)}<span>{book.format === 'audio' ? 'Audiobook' : 'Book'}</span></div>
      <div className="dialog-actions">{book.readUrl ? <button className="button primary" onClick={onRead}><BookOpen size={16} /> {book.source === 'Project Gutenberg' ? 'Read now' : 'Open reading source'}</button> : <button className="button disabled" title="Only authorized previews or borrow links are listed when the source provides one"><BookOpen size={16} /> No free reader link</button>}
        {book.previewUrl && <a className="button quiet" href={book.previewUrl} target="_blank" rel="noreferrer">Preview / borrow <ChevronRight size={15} /></a>}
        <button className={`button quiet ${saved ? 'is-saved' : ''}`} onClick={onToggle}>{saved ? <Check size={16} /> : <Plus size={16} />}{saved ? 'In library' : 'Add to library'}</button>
      </div><a className="source-link" href={book.infoUrl} target="_blank" rel="noreferrer">View source record <ChevronRight size={13} /></a>
    </div></div>
  </section></div>;
}

function AudioPanel({ book, onClose, queue, onQueue }: { book: AudioBook; onClose: () => void; queue: AudioBook[]; onQueue: (queue: AudioBook[]) => void }) {
  const [current, setCurrent] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const [sleep, setSleep] = useState(0);
  const [time, setTime] = useState(0); const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null); const timerRef = useRef<number | undefined>(undefined);
  const sections = book.sections || [];
  const tracks = sections.map((section) => ({ ...section, title: section.title || `Chapter ${section.section_number || ''}`.trim(), url: section.listen_url || section.file_name || '' })).filter((section) => /^https?:\/\//.test(section.url));
  const track = tracks[current];
  useEffect(() => { const audio = audioRef.current; if (audio) audio.playbackRate = speed; }, [speed, current]);
  useEffect(() => { if (!sleep) { window.clearTimeout(timerRef.current); return; } timerRef.current = window.setTimeout(() => { audioRef.current?.pause(); setPlaying(false); setSleep(0); }, sleep * 60_000); return () => window.clearTimeout(timerRef.current); }, [sleep]);
  useEffect(() => { setTime(0); setDuration(0); if (track) { if (playing) void audioRef.current?.play().catch(() => setPlaying(false)); else audioRef.current?.pause(); } }, [track, playing]);
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: author, album: book.title });
    navigator.mediaSession.setActionHandler('play', () => setPlaying(true));
    navigator.mediaSession.setActionHandler('pause', () => setPlaying(false));
    navigator.mediaSession.setActionHandler('previoustrack', () => setCurrent((value) => Math.max(0, value - 1)));
    navigator.mediaSession.setActionHandler('nexttrack', next);
    return () => { try { navigator.mediaSession.setActionHandler('nexttrack', null); navigator.mediaSession.setActionHandler('play', null); navigator.mediaSession.setActionHandler('pause', null); navigator.mediaSession.setActionHandler('previoustrack', null); } catch { /* action can be unsupported */ } };
  }, [book.id, current, queue]);
  function formatTime(value: number) { if (!Number.isFinite(value)) return '0:00'; return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`; }
  const title = book.title; const author = book.authors?.map((item) => `${item.first_name || ''} ${item.last_name || ''}`.trim()).join(', ') || 'LibriVox volunteer';
  function next() { if (current < tracks.length - 1) setCurrent(current + 1); else if (queue.length) { const [nextBook, ...rest] = queue; onQueue(rest); setCurrent(0); onClose(); window.dispatchEvent(new CustomEvent('nexus-play-audio', { detail: nextBook })); } }
  return <div className="veil" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="dialog audio-dialog">
    <button className="close-button" onClick={onClose} aria-label="Close"><X size={19} /></button><p className="eyebrow">LIBRIVOX · VOLUNTEER NARRATION</p>
    <div className="audio-head"><div className="audio-cover"><AudioLines size={35} /><span>LISTEN<br />INTO THE STORY</span></div><div><h2>{title}</h2><p className="byline">{author}</p><p className="dialog-copy">{book.totaltime ? `Full audiobook · ${book.totaltime}` : 'Public domain audiobook'}</p></div></div>
      <audio ref={audioRef} src={track?.url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={next} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onTimeUpdate={(event) => setTime(event.currentTarget.currentTime || 0)} />
    {!tracks.length ? <div className="empty-state">This listing has no direct chapter files. <a href={book.url_librivox} target="_blank" rel="noreferrer">Open the LibriVox catalog page</a> to choose an available edition.</div> : <>
      <div className="audio-seek"><span>{formatTime(time)}</span><input type="range" min="0" max={Math.max(1, duration)} step="1" value={Math.min(time, duration || 0)} onChange={(event) => { const nextTime = Number(event.target.value); setTime(nextTime); if (audioRef.current) audioRef.current.currentTime = nextTime; }} aria-label="Audio position" /><span>{formatTime(duration)}</span></div>
      <div className="audio-controls"><button onClick={() => setCurrent(Math.max(0, current - 1))} disabled={current === 0} aria-label="Previous chapter"><SkipBack size={17} /></button><button onClick={() => { const audio = audioRef.current; if (audio) audio.currentTime = Math.max(0, audio.currentTime - 15); }} aria-label="Back 15 seconds"><ChevronLeft size={19} /></button><button className="play-control" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button><button onClick={() => { const audio = audioRef.current; if (audio) audio.currentTime += 30; }} aria-label="Forward 30 seconds"><ChevronRight size={19} /></button><button onClick={next} aria-label="Next chapter"><SkipForward size={17} /></button></div>
      <div className="audio-options"><label>Speed<select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((n) => <option key={n} value={n}>{n}×</option>)}</select></label><label><Timer size={14} /> Sleep<select value={sleep} onChange={(e) => setSleep(Number(e.target.value))}><option value={0}>Off</option><option value={15}>15 min</option><option value={30}>30 min</option><option value={45}>45 min</option><option value={60}>60 min</option></select></label></div>
      <div className="chapter-list"><div className="chapter-head"><span>CHAPTERS</span><span>{tracks.length} tracks</span></div>{tracks.map((item, index) => <button className={index === current ? 'chapter active' : 'chapter'} key={`${item.id}-${index}`} onClick={() => { setCurrent(index); setPlaying(true); }}><span className="chapter-number">{index === current && playing ? <AudioLines size={14} /> : String(index + 1).padStart(2, '0')}</span><span>{item.title}</span><Play size={13} /></button>)}</div>
    </>}
  </section></div>;
}

export default function App() {
  const [page, setPage] = useState<Page>('Home'); const [theme, setTheme] = useState<Theme>('dark');
  const [library, setLibrary] = useState<ShelfEntry[]>(loadLibrary); const [query, setQuery] = useState(''); const [results, setResults] = useState<Book[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [failures, setFailures] = useState(0);
  const [selected, setSelected] = useState<Book | null>(null); const [readerBook, setReaderBook] = useState<Book | null>(null); const [localFile, setLocalFile] = useState<File | null>(null);
  const [shelfFilter, setShelfFilter] = useState<'all' | 'favorites' | 'wanted'>('all');
  const [audioResults, setAudioResults] = useState<AudioBook[]>([]); const [audioBook, setAudioBook] = useState<AudioBook | null>(null); const [queue, setQueue] = useState<AudioBook[]>([]);
  const [category, setCategory] = useState('All stories'); const [sort, setSort] = useState<'relevance' | 'newest'>('relevance'); const [authOpen, setAuthOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null); const authConfigured = Boolean(supabase); const [toast, setToast] = useState('');
  const fileInput = useRef<HTMLInputElement>(null); const audioInput = useRef<HTMLInputElement>(null); const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { persistLibrary(library); }, [library]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => setUserEmail(data.user?.email || null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserEmail(session?.user.email || null));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!supabase || !userEmail) return;
    let cancelled = false;
    void supabase.from('user_library').select('book_id,status,progress,metadata,favorite,updated_at').then(({ data, error: syncError }) => {
      if (cancelled || syncError || !data) return;
      const cloud: ShelfEntry[] = data.map((row) => ({ book: row.metadata as Book, status: row.status as ShelfStatus, progress: row.progress || 0, favorite: row.favorite || false, updatedAt: row.updated_at })).filter((entry) => entry.book?.id);
      if (cloud.length) setLibrary((local) => { const byId = new Map([...cloud, ...local].map((entry) => [entry.book.id, entry])); return [...byId.values()]; });
    });
    return () => { cancelled = true; };
  }, [userEmail]);
  useEffect(() => {
    if (!supabase || !userEmail) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      const rows = library.map((entry) => ({ user_id: data.user!.id, book_id: entry.book.id, status: entry.status, progress: entry.progress, favorite: entry.favorite, metadata: entry.book, updated_at: entry.updatedAt }));
      if (rows.length) void supabase!.from('user_library').upsert(rows, { onConflict: 'user_id,book_id' });
    });
  }, [library, userEmail]);
  useEffect(() => {
    const handler = (event: Event) => { const book = (event as CustomEvent<AudioBook>).detail; if (book) { setAudioBook(book); setPage('Audiobooks'); } };
    window.addEventListener('nexus-play-audio', handler); return () => window.removeEventListener('nexus-play-audio', handler);
  }, []);
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(id); }, [toast]);

  const savedIds = useMemo(() => new Set(library.map((entry) => entry.book.id)), [library]);
  const shownLibrary = shelfFilter === 'favorites' ? library.filter((entry) => entry.favorite) : shelfFilter === 'wanted' ? library.filter((entry) => entry.status === 'Want to read') : library;
  const reading = library.filter((entry) => entry.status === 'Reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const favorites = library.filter((entry) => entry.favorite);
  const doneCount = library.filter((entry) => entry.status === 'Finished').length;

  function showToast(message: string) { setToast(message); }
  async function loadBooks(search = query, targetPage: Page = 'Discover', sortMode = sort, categoryOverride = category) {
    abortRef.current?.abort(); const controller = new AbortController(); abortRef.current = controller;
    setBusy(true); setError(''); setPage(targetPage); setResults([]);
    try {
      const categoryQuery = categoryOverride !== 'All stories' && targetPage === 'Discover' ? `${search || ''} ${categoryOverride}`.trim() : search;
      const googleBooks = supabase && userEmail && googleBooksEnabled ? async (text: string) => {
        const { data, error: providerError } = await supabase!.functions.invoke<{ books?: Book[] }>('google-books', { body: { query: text, sort: targetPage === 'New releases' ? 'newest' : sortMode } });
        if (providerError) throw providerError;
        return data?.books || [];
      } : undefined;
      const data = await searchBooks(categoryQuery || (targetPage === 'New releases' ? 'books' : 'fiction'), { page: 1, sort: targetPage === 'New releases' ? 'newest' : sortMode, signal: controller.signal, googleBooks });
      if (controller.signal.aborted) return;
      setResults(data.books); setFailures(data.failures);
      if (!data.books.length && data.failures) setError('Catalogs are temporarily unavailable. Your saved library is still here.');
      else if (!data.books.length) setError('No matches found. Try a title, author, ISBN, publisher, or a broader phrase.');
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'The catalog request failed.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function loadAudio(search = '') {
    abortRef.current?.abort(); const controller = new AbortController(); abortRef.current = controller;
    setPage('Audiobooks'); setBusy(true); setError('');
    try { const data = await searchAudiobooks(search, controller.signal); if (!controller.signal.aborted) setAudioResults(data); }
    catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'LibriVox could not be reached.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  function navigate(next: Page) {
    setPage(next); setError(''); setQuery(''); setCategory('All stories'); if (next === 'My library') setShelfFilter('all');
    if (next === 'Discover') void loadBooks('', next);
    if (next === 'New releases') void loadBooks('books', next, 'newest');
    if (next === 'Audiobooks') void loadAudio('');
    if (next === 'Manga & comics') void loadBooks('manga comics graphic novels', next);
  }
  function search(event?: FormEvent) {
    event?.preventDefault(); const text = query.trim();
    if (page === 'Audiobooks') void loadAudio(text); else void loadBooks(text || 'fiction', page === 'New releases' ? 'Discover' : 'Discover');
  }
  function addBook(book: Book) { setLibrary((items) => upsertBook(items, book)); showToast(savedIds.has(book.id) ? 'Already in your library' : 'Added to your library'); }
  function toggleBook(book: Book) { if (savedIds.has(book.id)) { setLibrary((items) => items.filter((entry) => entry.book.id !== book.id)); if (book.local) void removeLocalFile(book.id); showToast('Removed from your library'); } else addBook(book); }
  function setStatus(id: string, status: ShelfStatus) { setLibrary((items) => items.map((entry) => entry.book.id === id ? { ...entry, status, updatedAt: new Date().toISOString() } : entry)); }
  function toggleFavorite(id: string) { setLibrary((items) => items.map((entry) => entry.book.id === id ? { ...entry, favorite: !entry.favorite } : entry)); }
  function openReader(book: Book) { setReaderBook(book); setSelected(null); setLocalFile(null); }
  async function readEntry(entry: ShelfEntry) { if (entry.book.local) { const stored = await loadLocalFile(entry.book.id); if (!stored) { showToast('This upload is no longer stored in this browser. Add the file again to read it.'); return; } setReaderBook(entry.book); setLocalFile(stored); return; } openReader(entry.book); }
  function onUpload(event: ChangeEvent<HTMLInputElement>, type: 'book' | 'audio') {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    const allowed = type === 'audio' ? /\.(mp3|m4a|ogg|wav|aac)$/i : /\.(epub|pdf|txt)$/i;
    if (!allowed.test(file.name)) { showToast(type === 'audio' ? 'Choose an MP3, M4A, OGG, WAV, or AAC file' : 'Choose an EPUB, PDF, or TXT file'); return; }
    if (file.size > 120 * 1024 * 1024) { showToast('Files must be under 120 MB'); return; }
    const book: Book = { id: `upload:${crypto.randomUUID()}`, title: file.name.replace(/\.[^.]+$/, ''), authors: ['Your upload'], source: 'Personal upload', sourceId: file.name, infoUrl: '#', access: 'Public text', local: true, format: type === 'audio' ? 'audio' : 'ebook' };
    if (type === 'audio') { const localAudio = { id: `local:${book.id}`, title: book.title, authors: [{ first_name: 'Your', last_name: 'file' }], sections: [{ id: 'local', title: file.name, listen_url: URL.createObjectURL(file) }] } satisfies AudioBook; setAudioBook(localAudio); setPage('Audiobooks'); }
    else { void saveLocalFile(book.id, file).then(() => { setLibrary((items) => upsertBook(items, book)); setLocalFile(file); setReaderBook(book); }).catch(() => showToast('Browser storage is unavailable. The file can be read for this session only.')); }
  }
  function handleReaderProgress(book: Book, percent: number) { setLibrary((items) => updateProgress(items, book.id, percent)); }

  const homeActivity = [...reading, ...library.filter((entry) => entry.status === 'Want to read')].slice(0, 4);
  const searchPlaceholder = page === 'Audiobooks' ? 'Find an audiobook or narrator' : 'Title, author, ISBN, subject…';

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('Home')}><span className="brand-symbol">N</span><span>NEXUS<span className="brand-small">BOOKS</span></span></button>
      <div className="nav-group"><p className="nav-label">YOUR WORLD</p>{nav.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => navigate(label)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'My library' && library.length > 0 && <small>{library.length}</small>}</button>)}</div>
      <div className="sidebar-divider" /><p className="nav-label">YOUR SHELVES</p>
      <button className={`nav-item compact ${page === 'My library' && shelfFilter === 'favorites' ? 'active' : ''}`} onClick={() => { setPage('My library'); setShelfFilter('favorites'); }}><Heart size={16} />Favorites</button>
      <button className={`nav-item compact ${page === 'My library' && shelfFilter === 'wanted' ? 'active' : ''}`} onClick={() => { setPage('My library'); setShelfFilter('wanted'); }}><Bookmark size={16} />Want to read</button>
      <div className="sidebar-spacer" />
      <div className="upgrade-card"><div className="upgrade-orbit">✳</div><p className="eyebrow">A WORLD OF WORDS</p><h3>Your next favorite<br />is out there.</h3><button onClick={() => navigate('Discover')}>Explore the library <ChevronRight size={14} /></button></div>
      <button className="profile-row" onClick={() => supabase ? setAuthOpen(true) : navigate('Settings')}><span className="avatar"><UserRound size={16} /></span><span><b>{userEmail ? userEmail.split('@')[0] : 'Guest reader'}</b><small>{userEmail ? 'Cloud sync on' : 'Your private nook'}</small></span><MoreHorizontal size={17} /></button>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-symbol">N</span>NEXUS BOOKS</div><div className="breadcrumbs"><span>Library</span><ChevronRight size={14} /><b>{page}</b></div><div className="top-tools"><form className="global-search" onSubmit={search}><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder} aria-label="Search books" /><kbd>↵</kbd></form><button className="round-tool" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button><button className="round-tool" onClick={() => supabase ? setAuthOpen(true) : navigate('Settings')} aria-label="Account"><UserRound size={16} /></button><button className="mobile-menu" onClick={() => navigate('My library')} aria-label="Open library"><Menu size={19} /></button></div></header>

      {page === 'Home' && <>
        <section className="hero"><div className="hero-glow" /><div className="hero-copy"><div className="eyebrow lime"><span className="live-dot" /> A LIBRARY WITHOUT BORDERS</div><h1>Your world,<br /><em>in words.</em></h1><p>Stories, ideas, and the voices behind them.<br />Find a new way into something wonderful.</p><div className="hero-actions"><button className="button primary" onClick={() => navigate('Discover')}><Compass size={16} /> Discover your next read</button><button className="button ghost" onClick={() => navigate('Audiobooks')}><Headphones size={16} /> Find a listen</button></div><div className="hero-foot"><span><span className="tiny-stars">✳ ✳ ✳</span> Start anywhere. Stay curious.</span><span>YOUR PERSONAL READING ROOM <span className="hero-arrow">↗</span></span></div></div><div className="hero-stack" aria-hidden="true"><div className="stack-glass" /><div className="stack-cover stack-back"><span>ESSAYS IN<br />CULTURE</span><i>VOL. 04</i></div><div className="stack-cover stack-mid"><span>THE ART<br />OF SEEING</span><i>J. BERGER</i></div><div className="stack-cover stack-front"><span>THE<br />WILD<br />UNKNOWN</span><i>JUNE 2026</i></div><span className="hero-spark">✳</span><span className="hero-spark two">✧</span><div className="hero-caption"><b>01 / 04</b><span>NEW PERSPECTIVES</span></div></div></section>
        <div className="stat-strip"><div><span>PUBLIC CATALOGS</span><b>Open collections</b></div><div><span>YOUR READING ROOM</span><b>{library.length} saved titles</b></div><div><span>THE RHYTHM</span><b>{doneCount} finished</b></div><div><span>YOUR FORMAT</span><b>Read · listen · roam</b></div></div>
        {homeActivity.length > 0 && <section className="content-section"><SectionTitle eyebrow="BACK IN YOUR WORLD" title="Pick up where you paused" action="View library" onAction={() => navigate('My library')} /><div className="continue-row">{homeActivity.map((entry) => <button className="continue-card" key={entry.book.id} onClick={() => readEntry(entry)}><Cover book={entry.book} /><span className="continue-info"><b>{entry.book.title}</b><small>{entry.book.authors[0] || entry.book.source}</small><span className="progress-line"><i style={{ width: `${Math.max(4, entry.progress)}%` }} /></span><small>{entry.progress ? `${entry.progress}% complete` : entry.status}</small></span><span className="continue-play"><Play size={14} fill="currentColor" /></span></button>)}</div></section>}
        <section className="content-section"><SectionTitle eyebrow="A FIRST PAGE, OR A THOUSANDTH" title="Classics, open to everyone" action="Explore catalog" onAction={() => navigate('Discover')} /><BookGrid books={curated.slice(0, 6)} onSelect={setSelected} savedIds={savedIds} onSave={addBook} /></section>
        <section className="content-section half-grid"><div><SectionTitle eyebrow="THE SPOKEN WORD" title="Listening, your way" action="Browse audio" onAction={() => navigate('Audiobooks')} /><div className="feature-panel audio-feature"><AudioLines size={27} /><div><b>Real voices. Public domain.</b><span>Browse volunteer-narrated LibriVox recordings.</span></div><button onClick={() => navigate('Audiobooks')}><ChevronRight size={17} /></button></div></div><div><SectionTitle eyebrow="MAKE IT YOURS" title="Your little library" action="Open shelf" onAction={() => navigate('My library')} /><button className="feature-panel upload-feature" onClick={() => fileInput.current?.click()}><div className="upload-icon"><Upload size={19} /></div><div><b>Bring a book you own</b><span>Read EPUB, PDF, and TXT files in your browser.</span></div><Plus size={17} /></button></div></section>
      </>}

      {(page === 'Discover' || page === 'New releases' || page === 'Manga & comics') && <section className="catalog-view"><div className="page-heading"><div><p className="eyebrow">{page === 'Discover' ? 'OPEN CATALOGS · MANY VOICES' : page === 'New releases' ? 'RECENTLY INDEXED · NOT A PUBLICATION DATE CLAIM' : 'SEQUENTIAL ART · ALL AGES AND GENRES'}</p><h1>{page === 'Discover' ? 'Find your next world.' : page === 'New releases' ? 'New to the shelves.' : 'Panels, worlds, stories.'}</h1><p className="subheading">{page === 'Discover' ? 'Search titles, authors, ISBNs, publishers, subjects, and more.' : page === 'New releases' ? 'Freshly cataloged records from Open Library and the Internet Archive.' : 'Discover comics, manga, manhwa, and graphic novels.'}</p></div><div className="catalog-actions"><label className="sort-control"><ListFilter size={15} /><select value={sort} onChange={(e) => { const next = e.target.value as 'relevance' | 'newest'; setSort(next); void loadBooks(query, page, next); }}><option value="relevance">Relevance</option><option value="newest">Recently indexed</option></select><ChevronDown size={14} /></label><button className="button quiet" onClick={() => fileInput.current?.click()}><Upload size={15} /> Upload</button></div></div>
        <div className="category-row">{quickCategories.map((item) => <button key={item} className={category === item ? 'category-chip selected' : 'category-chip'} onClick={() => { setCategory(item); if (page !== 'Manga & comics') void loadBooks(query, page, sort, item); }}>{item}</button>)}</div>
        <div className="result-meta"><span>{busy ? 'SEARCHING PUBLIC CATALOGS…' : `${results.length} results shown · ${failures ? `${failures} provider unavailable` : 'Open Library + Internet Archive'}`}</span><button onClick={() => void loadBooks(query, page)}>Refresh <ChevronRight size={13} /></button></div>
        {busy ? <LoadingGrid /> : error ? <ErrorState message={error} onRetry={() => void loadBooks(query, page)} /> : <BookGrid books={results} onSelect={setSelected} savedIds={savedIds} onSave={addBook} />}
        {!busy && results.length > 0 && <button className="load-more" onClick={() => showToast('More catalog pagination is coming in the next build.')}>You’re at the end of this page <span>·</span> search to explore more</button>}
      </section>}

      {page === 'Audiobooks' && <section className="catalog-view"><div className="page-heading"><div><p className="eyebrow">HUMAN-NARRATED · PUBLIC DOMAIN</p><h1>Let the story speak.</h1><p className="subheading">Volunteer voices from the LibriVox catalog. Choose an edition and a chapter.</p></div><button className="button quiet" onClick={() => audioInput.current?.click()}><Upload size={15} /> Play a file you own</button></div><form className="audio-search" onSubmit={(e) => { e.preventDefault(); void loadAudio(query); }}><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search an audiobook or author" /><button className="button primary">Find audio</button></form>{busy ? <LoadingGrid /> : error ? <ErrorState message={error} onRetry={() => void loadAudio(query)} /> : audioResults.length ? <div className="audio-grid">{audioResults.map((book) => <AudioCard key={book.id} book={book} onPlay={() => { setAudioBook(book); setQueue(audioResults.filter((item) => item.id !== book.id)); }} />)}</div> : <div className="empty-panel"><Headphones size={28} /><h3>Search the LibriVox shelves</h3><p>Public domain recordings, with chapter files and narrator details when the catalog provides them.</p></div>}</section>}

      {page === 'My library' && <section className="catalog-view"><div className="page-heading"><div><p className="eyebrow">YOUR SPACE · SAVED IN THIS BROWSER{userEmail ? ' · CLOUD SYNC' : ''}</p><h1>{shelfFilter === 'favorites' ? 'Books you love.' : shelfFilter === 'wanted' ? 'For another day.' : 'Your shelves, your pace.'}</h1><p className="subheading">Keep the books you want to find again. Your local shelf works without an account.</p></div><div className="catalog-actions"><button className="button quiet" onClick={() => authConfigured ? setAuthOpen(true) : showToast('Connect your Supabase project in the deployment environment to enable account sync.')}>{userEmail ? <Check size={15} /> : <LogIn size={15} />}{userEmail ? 'Synced' : 'Sync across devices'}</button><button className="button primary" onClick={() => fileInput.current?.click()}><Upload size={15} /> Upload a book</button></div></div><div className="library-summary"><div><LibraryBig size={17} /><span>{library.length} titles saved</span></div><div><BookOpen size={17} /><span>{reading.length} in progress</span></div><div><Star size={17} /><span>{favorites.length} favorites</span></div><button onClick={() => { const blob = new Blob([JSON.stringify(library, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'nexus-library.json'; a.click(); URL.revokeObjectURL(url); }}><Download size={15} /> Export shelf</button></div>{shownLibrary.length ? <div className="library-list">{shownLibrary.map((entry) => <LibraryRow key={entry.book.id} entry={entry} onOpen={() => void readEntry(entry)} onRemove={() => toggleBook(entry.book)} onFavorite={() => toggleFavorite(entry.book.id)} onStatus={(status) => setStatus(entry.book.id, status)} />)}</div> : <div className="empty-panel"><LibraryBig size={29} /><h3>{library.length ? 'Nothing on this shelf yet.' : 'A shelf with room to grow.'}</h3><p>{library.length ? 'Save a book here and it will be easy to find.' : 'Add a title from Discover or read an EPUB, PDF, or TXT file you already have.'}</p><button className="button primary" onClick={() => navigate('Discover')}>Explore books <ChevronRight size={15} /></button></div>}</section>}

      {page === 'Reading stats' && <section className="catalog-view"><div className="page-heading"><div><p className="eyebrow">A RECORD OF WHERE YOU’VE BEEN</p><h1>Little by little.</h1><p className="subheading">Your reading history stays in this browser unless you connect your own Supabase project.</p></div></div><div className="stats-grid"><div><span>IN YOUR LIBRARY</span><b>{library.length}</b><small>saved titles</small></div><div><span>IN PROGRESS</span><b>{reading.length}</b><small>books open</small></div><div><span>FINISHED</span><b>{doneCount}</b><small>completed stories</small></div><div><span>READING MOMENTUM</span><b>{library.reduce((sum, entry) => sum + entry.progress, 0)}%</b><small>total progress across your shelf</small></div></div><div className="stats-lower"><div className="surface-card"><p className="eyebrow">YOUR CURRENT CHAPTERS</p><h3>Keep the thread.</h3>{reading.length ? reading.map((entry) => <LibraryRow key={entry.book.id} entry={entry} onOpen={() => readEntry(entry)} onRemove={() => toggleBook(entry.book)} onFavorite={() => toggleFavorite(entry.book.id)} onStatus={(status) => setStatus(entry.book.id, status)} compact />) : <p className="subheading">When you start a title from your shelf, your progress will appear here.</p>}</div><div className="surface-card"><p className="eyebrow">A NOTE ON PRIVACY</p><h3>Your reading is yours.</h3><p className="dialog-copy">This build keeps your shelf in local browser storage. Add your own Supabase project in the private deployment environment to turn on account sync. No reading activity is sent to a third-party analytics service.</p><button className="text-link" onClick={() => navigate('Settings')}>See setup notes <ChevronRight size={14} /></button></div></div></section>}

      {page === 'Settings' && <section className="catalog-view"><div className="page-heading"><div><p className="eyebrow">PREFERENCES · PRIVACY · CONNECTIONS</p><h1>Make it feel like yours.</h1><p className="subheading">A few thoughtful settings for your reading room.</p></div></div><div className="settings-layout"><div className="surface-card"><p className="eyebrow">APPEARANCE</p><h3>Choose your reading room.</h3><div className="setting-row"><div><b>Interface theme</b><small>Switch between low-light ink and warm paper.</small></div><div className="theme-switch"><button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={15} /> Night</button><button className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><Sun size={15} /> Day</button></div></div></div><div className="surface-card"><p className="eyebrow">ACCOUNTS</p><h3>{authConfigured ? 'Supabase connection ready.' : 'Bring your own cloud.'}</h3><p className="dialog-copy">{authConfigured ? 'Email sign-in and private library sync are enabled. The database migration in supabase/migrations must be applied before cloud sync can save.' : 'Email accounts and cross-device sync are optional. Configure your own Supabase project URL and publishable key in the deployment environment. Never add a service role key to a VITE_* variable.'}</p><button className="button quiet" onClick={() => authConfigured ? setAuthOpen(true) : showToast('See README: Supabase setup needs your own project credentials.')}><Settings2 size={15} /> {authConfigured ? 'Account settings' : 'Connection not configured'}</button></div><div className="surface-card"><p className="eyebrow">CATALOG SOURCES</p><h3>Open shelves, clearly labeled.</h3><div className="provider-list"><span><i className="provider-dot green" /> Open Library <small>Discovery · no key</small></span><span><i className="provider-dot green" /> Internet Archive <small>Metadata · access varies</small></span><span><i className="provider-dot green" /> LibriVox <small>Volunteer audio · no key</small></span><span><i className="provider-dot green" /> Project Gutenberg <small>Public domain texts</small></span><span><i className="provider-dot gray" /> Google Books <small>Not connected · key/backend needed</small></span></div></div><div className="surface-card"><p className="eyebrow">YOUR DATA</p><h3>Keep a copy of your shelf.</h3><p className="dialog-copy">Export the books and reading progress saved in this browser as a JSON file.</p><button className="button quiet" onClick={() => { const blob = new Blob([JSON.stringify(library, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'nexus-library.json'; a.click(); URL.revokeObjectURL(url); }}><Download size={15} /> Export library data</button></div></div></section>}
      <footer className="footer"><span>© 2026 NEXUS BOOKS</span><span>Stories cross borders. Access still follows the source.</span><a href="https://openlibrary.org/developers/api" target="_blank" rel="noreferrer">Catalog sources <ChevronRight size={12} /></a></footer>
    </main>

    <input ref={fileInput} type="file" accept=".epub,.pdf,.txt" hidden onChange={(event) => onUpload(event, 'book')} />
    <input ref={audioInput} type="file" accept="audio/*,.mp3,.m4a,.ogg,.wav,.aac" hidden onChange={(event) => onUpload(event, 'audio')} />
    {selected && <BookDialog book={selected} saved={savedIds.has(selected.id)} onClose={() => setSelected(null)} onToggle={() => toggleBook(selected)} onRead={() => openReader(selected)} />}
    {readerBook && <Suspense fallback={<div className="reader-veil"><div className="reader-loading"><span className="spinner" /><p>Opening the reader…</p></div></div>}><Reader book={readerBook} localFile={localFile} progress={library.find((entry) => entry.book.id === readerBook.id)?.progress || 0} onClose={() => { setReaderBook(null); setLocalFile(null); }} onProgress={(percent) => handleReaderProgress(readerBook, percent)} onSave={() => addBook(readerBook)} saved={savedIds.has(readerBook.id)} /></Suspense>}
    {audioBook && <AudioPanel key={audioBook.id} book={audioBook} onClose={() => setAudioBook(null)} queue={queue} onQueue={setQueue} />}
    {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} session={userEmail} onSession={setUserEmail} />}
    {toast && <div className="toast"><Check size={14} />{toast}</div>}
    <nav className="bottom-nav">{nav.slice(0, 5).map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon size={17} /><span>{label === 'New releases' ? 'New' : label === 'Manga & comics' ? 'Manga' : label === 'Audiobooks' ? 'Audio' : label === 'Discover' ? 'Explore' : label}</span></button>)}</nav>
  </div>;
}

function SectionTitle({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action: string; onAction: () => void }) {
  return <div className="section-title"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div><button className="text-link" onClick={onAction}>{action}<ChevronRight size={14} /></button></div>;
}
function BookGrid({ books, onSelect, savedIds, onSave }: { books: Book[]; onSelect: (book: Book) => void; savedIds: Set<string>; onSave: (book: Book) => void }) {
  if (!books.length) return <div className="empty-panel"><BookOpen size={28} /><h3>More pages, fewer dead ends.</h3><p>Try another search or come back when the catalog providers are available.</p></div>;
  return <div className="book-grid">{books.map((book) => <article className="book-card" key={book.id}>
    <button className="cover-button" onClick={() => onSelect(book)} aria-label={`View ${book.title}`}><Cover book={book} /><span className="cover-hover"><BookOpen size={16} /> Details</span></button>
    <div className="book-card-meta"><div><button className="book-card-title" onClick={() => onSelect(book)}>{book.title}</button><span className="book-card-author">{book.authors[0] || 'Unknown author'}</span></div><button className={`save-icon ${savedIds.has(book.id) ? 'saved' : ''}`} onClick={() => onSave(book)} aria-label={savedIds.has(book.id) ? 'In library' : 'Add to library'}>{savedIds.has(book.id) ? <Check size={15} /> : <Plus size={15} />}</button></div>
    <div className="book-card-foot"><span>{book.source}</span><span>{book.year || '—'}</span></div><div className="hidden-access"><AccessPill access={book.access} /></div>
  </article>)}</div>;
}
function LoadingGrid() { return <div className="book-grid loading-grid">{Array.from({ length: 8 }, (_, index) => <div className="loading-card" key={index}><div /><span /><i /></div>)}</div>; }
function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) { return <div className="empty-panel error-panel"><CircleHelp size={27} /><h3>The shelves are quiet for a moment.</h3><p>{message}</p><button className="button quiet" onClick={onRetry}>Try again <ChevronRight size={15} /></button></div>; }
function AudioCard({ book, onPlay }: { book: AudioBook; onPlay: () => void }) {
  const author = book.authors?.map((person) => `${person.first_name || ''} ${person.last_name || ''}`.trim()).join(', ') || 'LibriVox volunteer';
  return <article className="audio-card"><div className="audio-card-art">{book.coverart_thumbnail ? <img src={book.coverart_thumbnail} alt="" loading="lazy" /> : <AudioLines size={30} />}<button className="audio-play" onClick={onPlay} aria-label={`Play ${book.title}`}><Play size={15} fill="currentColor" /></button></div><div className="audio-card-info"><span className="eyebrow">LIBRIVOX · HUMAN NARRATION</span><h3>{book.title}</h3><p>{author}</p><span className="audio-runtime"><Clock3 size={12} />{book.totaltime || 'Runtime varies'} · {book.sections?.length || 0} chapters</span></div><button className="queue-button" onClick={onPlay} aria-label="Open chapters"><MoreHorizontal size={18} /></button></article>;
}
function LibraryRow({ entry, onOpen, onRemove, onFavorite, onStatus, compact = false }: { entry: ShelfEntry; onOpen: () => void; onRemove: () => void; onFavorite: () => void; onStatus: (status: ShelfStatus) => void; compact?: boolean }) {
  return <article className={`library-row ${compact ? 'compact-row' : ''}`}><button className="row-cover-button" onClick={onOpen}><Cover book={entry.book} /></button><div className="library-row-info"><button className="row-title" onClick={onOpen}>{entry.book.title}</button><span>{entry.book.authors[0] || entry.book.source}</span><div className="row-progress"><i style={{ width: `${entry.progress}%` }} /></div><small>{entry.progress ? `${entry.progress}% complete` : entry.book.access}</small></div><select className="status-select" value={entry.status} onChange={(e) => onStatus(e.target.value as ShelfStatus)}><option>Want to read</option><option>Reading</option><option>Finished</option><option>Paused</option></select><button className={`save-icon row-fav ${entry.favorite ? 'saved' : ''}`} onClick={onFavorite} aria-label="Toggle favorite"><Heart size={16} fill={entry.favorite ? 'currentColor' : 'none'} /></button><button className="remove-button" onClick={onRemove} aria-label="Remove from library"><X size={16} /></button></article>;
}

