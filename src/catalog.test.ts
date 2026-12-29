import { describe, expect, it } from 'vitest';
import { fromOpenLibrary, normalizeKey } from './catalog';
import { updateProgress, upsertBook } from './library';

describe('catalog normalization', () => {
  it('merges a title and its author into a stable matching key', () => {
    expect(normalizeKey('Pride: Prejudice', ['Jane Austen'])).toBe(normalizeKey('Pride & Prejudice', ['Jane Austen']));
  });
  it('does not infer free full text from catalog presence alone', () => {
    const book = fromOpenLibrary({ key: '/works/OL1W', title: 'Example', author_name: ['A Writer'], ebook_access: 'no_ebook' });
    expect(book?.access).toBe('Catalog only');
    expect(book?.readUrl).toBeUndefined();
  });
  it('labels public Open Library access and only links to the matching archive item', () => {
    const book = fromOpenLibrary({ key: '/works/OL1W', title: 'Example', ebook_access: 'public', ia: ['examplebook'] });
    expect(book?.access).toBe('Public text');
    expect(book?.readUrl).toContain('/details/examplebook');
  });
});

describe('personal library', () => {
  const book = { id: 'ol:example', title: 'Example', authors: ['A Writer'], source: 'Open Library', sourceId: 'x', infoUrl: 'https://openlibrary.org', access: 'Catalog only' as const };
  it('adds each book once and tracks reading progress', () => {
    const shelf = upsertBook(upsertBook([], book), book);
    expect(shelf).toHaveLength(1);
    expect(updateProgress(shelf, book.id, 46)[0]).toMatchObject({ progress: 46, status: 'Reading' });
  });
});
