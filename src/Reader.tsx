import { useEffect, useRef, useState } from 'react';
import type { Book } from './catalog';
import { getGutenbergText } from './catalog';
import { Bookmark, BookOpen, ChevronLeft, ChevronRight, Download, Highlighter, List, Minus, Plus, Quote, X } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ePub from 'epubjs';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
type Props = { book: Book; localFile: File | null; progress: number; onClose: () => void; onProgress: (percent: number) => void; onSave: () => void; saved: boolean };
type Note = { quote: string; createdAt: string };
const NOTE_KEY = 'nexus-reader-notes-v1';

export default function Reader({ book, localFile, progress, onClose, onProgress, onSave, saved }: Props) {
  const [content, setContent] = useState(''); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [fontSize, setFontSize] = useState(19); const [readerTheme, setReaderTheme] = useState<'paper' | 'sepia' | 'night'>('paper');
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null); const [pdfPage, setPdfPage] = useState(1); const [pdfPages, setPdfPages] = useState(0);
  const [epubBook, setEpubBook] = useState<ReturnType<typeof ePub> | null>(null); const [toc, setToc] = useState<{ label: string; href: string }[]>([]);
  const notesKey = `${NOTE_KEY}:${book.id}`;
  const [showToc, setShowToc] = useState(false); const [notes, setNotes] = useState<Note[]>(() => { try { return JSON.parse(localStorage.getItem(`${NOTE_KEY}:${book.id}`) || '[]') as Note[]; } catch { return []; } });
  const [selection, setSelection] = useState(''); const [readerMode, setReaderMode] = useState<'reading' | 'notes'>('reading');
  const textArea = useRef<HTMLDivElement>(null); const epubHost = useRef<HTMLDivElement>(null); const pdfCanvas = useRef<HTMLCanvasElement>(null);
  const renditionRef = useRef<ReturnType<ReturnType<typeof ePub>['renderTo']> | null>(null);
  const [bookmark, setBookmark] = useState(() => localStorage.getItem(`nexus-bookmark:${book.id}`) === '1');

  useEffect(() => {
    let active = true; let created: ReturnType<typeof ePub> | null = null; let pdfTask: pdfjs.PDFDocumentLoadingTask | null = null;
    setBusy(true); setError(''); setRemoteUrl(''); setContent(''); setPdf(null); setEpubBook(null); setPdfPage(1); setPdfPages(0);
    async function open() {
      try {
        if (localFile) {
          const ext = localFile.name.split('.').pop()?.toLowerCase();
          const data = await localFile.arrayBuffer(); if (!active) return;
          if (ext === 'txt') { setContent(new TextDecoder().decode(data)); setBusy(false); return; }
          if (ext === 'pdf') { pdfTask = pdfjs.getDocument({ data: new Uint8Array(data) }); const loadedPdf = await pdfTask.promise; if (!active) { void pdfTask.destroy(); return; } setPdf(loadedPdf); setPdfPages(loadedPdf.numPages); setBusy(false); return; }
          if (ext === 'epub') {
            created = ePub(data); setEpubBook(created); const navigation = await created.loaded.navigation;
            if (!active) return;
            setToc(navigation.toc.map((item) => ({ label: item.label, href: item.href })));
            setBusy(false); return;
          }
        }
        if (book.source === 'Project Gutenberg') {
          setContent(await getGutenbergText(book.sourceId)); if (active) setBusy(false); return;
        }
        if (book.readUrl) { setRemoteUrl(book.readUrl); setBusy(false); return; }
        throw new Error('This catalog record has no online reading edition. You can open its source record to check access, or add an EPUB, PDF, or TXT you own.');
      } catch (cause) { if (active) { setError(cause instanceof Error ? cause.message : 'This book could not be opened.'); setBusy(false); } }
    }
    void open();
    return () => { active = false; void pdfTask?.destroy(); void created?.destroy(); };
  }, [book.id, localFile]);

  useEffect(() => {
    if (!pdf || !pdfCanvas.current) return; let alive = true; let renderTask: pdfjs.RenderTask | undefined;
    void pdf.getPage(pdfPage).then((page) => {
      if (!alive || !pdfCanvas.current) return;
      const available = Math.max(340, Math.min(850, (textArea.current?.clientWidth || 720) - 54));
      const base = page.getViewport({ scale: 1 }); const viewport = page.getViewport({ scale: available / base.width });
      const canvas = pdfCanvas.current; const context = canvas.getContext('2d'); if (!context) return;
      canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
      renderTask = page.render({ canvas, canvasContext: context, viewport });
      return renderTask.promise;
    }).catch((cause) => { if (alive && (cause as Error)?.name !== 'RenderingCancelledException') setError('This PDF page could not be rendered.'); });
    return () => { alive = false; renderTask?.cancel(); };
  }, [pdf, pdfPage]);

  useEffect(() => {
    if (!epubBook || !epubHost.current) return;
    const rendition = epubBook.renderTo(epubHost.current, { width: '100%', height: '100%', flow: 'paginated', spread: 'none', allowScriptedContent: false });
    renditionRef.current = rendition;
    void rendition.display();
    const onLocation = (location: { start?: { percentage?: number } }) => { if (location.start?.percentage != null) onProgress(Math.round(location.start.percentage * 100)); };
    rendition.on('relocated', onLocation);
    return () => { rendition.off('relocated', onLocation); rendition.destroy(); renditionRef.current = null; };
  }, [epubBook]);

  useEffect(() => {
    if (!content || !textArea.current) return;
    const onScroll = () => { const el = textArea.current; if (!el) return; const pct = (el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * 100; onProgress(Math.round(pct)); };
    const element = textArea.current; element.addEventListener('scroll', onScroll, { passive: true }); return () => element.removeEventListener('scroll', onScroll);
  }, [content]);
  useEffect(() => { localStorage.setItem(notesKey, JSON.stringify(notes)); }, [notes, notesKey]);
  useEffect(() => { localStorage.setItem(`nexus-bookmark:${book.id}`, bookmark ? '1' : '0'); }, [bookmark, book.id]);
  useEffect(() => { if (pdfPages > 1) onProgress(Math.round((pdfPage / pdfPages) * 100)); }, [pdfPage, pdfPages]);

  function saveSelection() { const quote = window.getSelection()?.toString().trim(); if (!quote) return; setNotes((items) => [{ quote, createdAt: new Date().toISOString() }, ...items]); setSelection(''); window.getSelection()?.removeAllRanges(); }
  function downloadNotes() { const text = notes.map((item) => `“${item.quote}”\n${new Date(item.createdAt).toLocaleString()}`).join('\n\n'); const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${book.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-notes.txt`; anchor.click(); URL.revokeObjectURL(url); }
  function jumpTo(href: string) { void renditionRef.current?.display(href); setShowToc(false); }
  const textWords = content ? content.split(/\s+/).filter(Boolean).length : 0;
  return <div className="reader-veil"><section className={`reader-window reader-${readerTheme}`}>
    <header className="reader-bar"><div className="reader-brand"><span className="reader-brand-icon">N</span><span><b>{book.title}</b><small>{book.authors[0] || book.source}</small></span></div><div className="reader-top-actions"><button className="reader-tool" onClick={() => setReaderMode(readerMode === 'notes' ? 'reading' : 'notes')}><Highlighter size={15} /> <span>Notes{notes.length ? ` (${notes.length})` : ''}</span></button><button className={`reader-tool ${bookmark ? 'bookmarked' : ''}`} onClick={() => setBookmark(!bookmark)}><Bookmark size={15} fill={bookmark ? 'currentColor' : 'none'} /><span>{bookmark ? 'Saved' : 'Bookmark'}</span></button><button className="reader-tool" onClick={onSave}>{saved ? <span>In library ✓</span> : <span>Save to library</span>}</button><button className="reader-close" onClick={onClose} aria-label="Close reader"><X size={19} /></button></div></header>
    <div className="reader-layout">{showToc && <aside className="reader-toc"><div><span className="eyebrow">IN THIS BOOK</span><button onClick={() => setShowToc(false)} aria-label="Close contents"><X size={15} /></button></div>{toc.length ? toc.map((item) => <button key={item.href} onClick={() => jumpTo(item.href)}>{item.label}</button>) : <p>Chapter navigation is available when the edition supplies a table of contents.</p>}</aside>}
      <main className="reader-main"><div className="reader-toolbar"><div><button onClick={() => setShowToc(!showToc)}><List size={15} /> Contents</button><span className="reader-sep" /><button onClick={() => setReaderTheme(readerTheme === 'paper' ? 'sepia' : readerTheme === 'sepia' ? 'night' : 'paper')}>{readerTheme === 'night' ? 'Night' : readerTheme === 'sepia' ? 'Sepia' : 'Paper'}</button></div><div className="reader-type-controls"><button onClick={() => setFontSize(Math.max(14, fontSize - 1))} aria-label="Smaller text"><Minus size={14} /></button><span>{fontSize}</span><button onClick={() => setFontSize(Math.min(30, fontSize + 1))} aria-label="Larger text"><Plus size={14} /></button><button onClick={() => setReaderMode(readerMode === 'notes' ? 'reading' : 'notes')}><Quote size={14} /></button></div></div>
      {busy ? <div className="reader-loading"><span className="spinner" /><p>Opening the book…</p></div> : error ? <div className="reader-message"><BookOpen size={26} /><h2>We couldn’t open this edition.</h2><p>{error}</p>{book.infoUrl !== '#' && <a className="button primary" href={book.infoUrl} target="_blank" rel="noreferrer">Open the source record <ChevronRight size={15} /></a>}</div> : <>
        {readerMode === 'notes' && <aside className="notes-panel"><div className="notes-panel-title"><b>Highlights & notes</b><button onClick={downloadNotes}><Download size={14} /> Export</button></div><p className="notes-tip">Select a passage, then use “Save selection” below the page.</p>{notes.length ? notes.map((note, index) => <div className="note-item" key={`${note.createdAt}-${index}`}><span>{note.quote}</span><small>{new Date(note.createdAt).toLocaleDateString()}</small></div>) : <p className="notes-empty">Your highlighted passages will collect here.</p>}</aside>}
        <div className="reading-scroller" ref={textArea} onMouseUp={() => setSelection(window.getSelection()?.toString().trim() || '')}>
        {content ? <article className="text-reader" style={{ fontSize }}><p className="reader-kicker">{book.source === 'Project Gutenberg' ? 'PROJECT GUTENBERG · PUBLIC DOMAIN TEXT' : 'YOUR PERSONAL COPY'}</p><h1>{book.title}</h1><p className="reader-by">{book.authors.join(', ')}</p>{content.split(/\n\s*\n/).slice(0, 500).map((paragraph, index) => <p key={index}>{paragraph.trim()}</p>)}</article> : pdf ? <div className="pdf-stage"><canvas ref={pdfCanvas} /><div className="pdf-pagination"><button disabled={pdfPage <= 1} onClick={() => setPdfPage(pdfPage - 1)}><ChevronLeft size={16} /></button><span>Page {pdfPage} of {pdfPages}</span><button disabled={pdfPage >= pdfPages} onClick={() => setPdfPage(pdfPage + 1)}><ChevronRight size={16} /></button></div></div> : epubBook ? <div className="epub-stage" ref={epubHost} /> : remoteUrl ? <div className="reader-message"><BookOpen size={26} /><h2>Continue with the source.</h2><p>This reading edition is hosted by {book.source}. Open it there to respect its reader and access rules.</p><a className="button primary" href={remoteUrl} target="_blank" rel="noreferrer">Open authorized reading source <ChevronRight size={15} /></a></div> : null}
        </div>
        {selection && <button className="save-highlight" onClick={saveSelection}><Highlighter size={15} /> Save selection</button>}
      </>}
      <footer className="reader-footer"><span><BookOpen size={13} /> {textWords ? `${textWords.toLocaleString()} words in this excerpt` : book.local ? 'Personal copy' : 'Reading progress is saved in your shelf'}</span><span>{progress}% read</span></footer></main></div>
  </section></div>;
}

