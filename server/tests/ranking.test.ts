import { describe, it, expect } from 'vitest';
import { scoreArticle, rankArticles, type ScorableArticle } from '../src/ranking/score';

describe('scoreArticle — weighting', () => {
  it('weights a title hit (×3) higher than a summary hit (×1)', () => {
    const titleHit = scoreArticle({ title: 'AI is here', summary: 'nothing' }, ['ai']);
    const summaryHit = scoreArticle({ title: 'nothing', summary: 'AI is here' }, ['ai']);
    expect(titleHit.score).toBe(3);
    expect(summaryHit.score).toBe(1);
    expect(titleHit.score).toBeGreaterThan(summaryHit.score);
  });

  it('weights a multi-word phrase higher than a single word', () => {
    const article: ScorableArticle = { title: 'machine learning advances', summary: '' };
    const phrase = scoreArticle(article, ['machine learning']);
    const single = scoreArticle(article, ['machine']);
    expect(phrase.score).toBeGreaterThan(single.score);
  });

  it('matches single words on word boundaries (no partial matches)', () => {
    const result = scoreArticle({ title: 'rainfall in Spain', summary: '' }, ['ai']);
    expect(result.score).toBe(0);
    expect(result.matchedKeywords).toEqual([]);
  });

  it('returns matchedKeywords (original casing) for keywords with ≥1 hit', () => {
    const result = scoreArticle({ title: 'AI and Climate', summary: 'space too' }, [
      'AI',
      'climate',
      'finance',
    ]);
    expect(result.matchedKeywords).toEqual(['AI', 'climate']);
  });

  it('scores zero with no matches', () => {
    const result = scoreArticle({ title: 'cooking tips', summary: 'recipes' }, ['ai', 'climate']);
    expect(result.score).toBe(0);
    expect(result.matchedKeywords).toEqual([]);
  });
});

describe('rankArticles — ordering and hideUnmatched', () => {
  const older = new Date('2026-06-10T00:00:00Z');
  const newer = new Date('2026-06-18T00:00:00Z');

  it('orders by score desc, then publishedAt desc', () => {
    const articles: ScorableArticle[] = [
      { title: 'no match', summary: '', publishedAt: newer },
      { title: 'AI', summary: '', publishedAt: older },
      { title: 'AI AI', summary: '', publishedAt: older },
    ];
    const ranked = rankArticles(articles, ['ai']);
    expect(ranked.map((r) => r.score)).toEqual([6, 3, 0]);
  });

  it('breaks score ties by recency (newer first)', () => {
    const articles: ScorableArticle[] = [
      { title: 'AI old', summary: '', publishedAt: older },
      { title: 'AI new', summary: '', publishedAt: newer },
    ];
    const ranked = rankArticles(articles, ['ai']);
    expect(ranked[0].article.title).toBe('AI new');
    expect(ranked[1].article.title).toBe('AI old');
  });

  it('drops score-0 items when hideUnmatched is set, keeps them otherwise', () => {
    const articles: ScorableArticle[] = [
      { title: 'AI', summary: '', publishedAt: newer },
      { title: 'unrelated', summary: '', publishedAt: newer },
    ];
    expect(rankArticles(articles, ['ai'], { hideUnmatched: true })).toHaveLength(1);
    expect(rankArticles(articles, ['ai'], { hideUnmatched: false })).toHaveLength(2);
  });
});
