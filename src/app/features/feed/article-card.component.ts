import { Component, computed, input, output } from '@angular/core';
import { ArticleDto, UpdateArticleRequest } from '../../shared/models';
import { relativeTime } from '../../shared/relative-time';

interface SummaryFragment {
  text: string;
  matched: boolean;
}

@Component({
  selector: 'app-article-card',
  templateUrl: './article-card.component.html',
  styleUrl: './article-card.component.scss',
})
export class ArticleCardComponent {
  readonly article = input.required<ArticleDto>();
  readonly action = output<UpdateArticleRequest>();

  protected readonly publishedRelative = computed(() =>
    relativeTime(this.article().publishedAt),
  );

  protected readonly relevanceLabel = computed(() => {
    const score = this.article().relevanceScore;
    return score > 0 ? `Relevance ${score}` : 'No keyword match';
  });

  /** Split the summary into fragments, flagging matched keywords for highlight. */
  protected readonly summaryFragments = computed<SummaryFragment[]>(() => {
    const article = this.article();
    const summary = article.summary ?? '';
    const keywords = article.matchedKeywords.filter((k) => k.trim().length > 0);
    if (!summary || keywords.length === 0) {
      return summary ? [{ text: summary, matched: false }] : [];
    }
    const lowered = new Set(keywords.map((k) => k.toLowerCase()));
    const escaped = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    return summary
      .split(regex)
      .filter((part) => part.length > 0)
      .map((part) => ({ text: part, matched: lowered.has(part.toLowerCase()) }));
  });

  protected toggleRead(): void {
    this.action.emit({ isRead: !this.article().isRead });
  }

  protected toggleSaved(): void {
    this.action.emit({ isSaved: !this.article().isSaved });
  }

  protected toggleHidden(): void {
    this.action.emit({ isHidden: !this.article().isHidden });
  }
}
