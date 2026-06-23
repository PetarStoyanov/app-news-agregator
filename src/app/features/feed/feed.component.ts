import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeedService } from './feed.service';
import { ArticleCardComponent } from './article-card.component';
import { SourcesService } from '../../core/sources.service';
import { TopicsService } from '../../core/topics.service';
import { extractErrorMessage } from '../../core/http-error.util';
import { MultiSelectComponent, MultiSelectOption } from '../../shared/ui/multi-select.component';
import {
  ArticleDto,
  FeedFilters,
  FeedStatus,
  Source,
  Topic,
  UpdateArticleRequest,
} from '../../shared/models';

const PAGE_SIZE = 20;

type StatusOption = 'all' | FeedStatus;

@Component({
  selector: 'app-feed',
  imports: [FormsModule, ArticleCardComponent, MultiSelectComponent],
  templateUrl: './feed.component.html',
  styleUrl: './feed.component.scss',
})
export class FeedComponent {
  private readonly feedService = inject(FeedService);
  private readonly sourcesService = inject(SourcesService);
  private readonly topicsService = inject(TopicsService);

  // Filter state. Sources and topics are multi-select; they default to "all"
  // once loaded so the feed shows everything until the user narrows it down.
  protected readonly selectedSources = signal<string[]>([]);
  protected readonly selectedTopics = signal<string[]>([]);
  protected readonly fromFilter = signal('');
  protected readonly toFilter = signal('');
  protected readonly statusFilter = signal<StatusOption>('all');
  protected readonly page = signal(1);

  // Data + UI state.
  protected readonly articles = signal<ArticleDto[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly refreshing = signal(false);
  protected readonly refreshMessage = signal<string | null>(null);

  protected readonly sources = signal<Source[]>([]);
  protected readonly topics = signal<Topic[]>([]);

  protected readonly sourceOptions = computed<MultiSelectOption[]>(() =>
    this.sources().map((s) => ({ value: s.id, label: s.title })),
  );
  protected readonly topicOptions = computed<MultiSelectOption[]>(() =>
    this.topics().map((t) => ({ value: t.keyword, label: t.keyword })),
  );

  // The feed is only meaningful with at least one source and one topic chosen;
  // this gates both the query and the Refresh button.
  protected readonly canQuery = computed(
    () => this.selectedSources().length > 0 && this.selectedTopics().length > 0,
  );

  protected readonly pageSize = PAGE_SIZE;
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / PAGE_SIZE)),
  );
  protected readonly hasPrev = computed(() => this.page() > 1);
  protected readonly hasNext = computed(() => this.page() < this.totalPages());
  protected readonly rangeStart = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * PAGE_SIZE + 1,
  );
  protected readonly rangeEnd = computed(() =>
    Math.min(this.page() * PAGE_SIZE, this.total()),
  );

  constructor() {
    this.loadSources();
    this.loadTopics();
    this.loadFeed();
  }

  private buildFilters(): FeedFilters {
    const filters: FeedFilters = {
      page: this.page(),
      pageSize: PAGE_SIZE,
      sources: this.selectedSources(),
      topics: this.selectedTopics(),
    };
    if (this.fromFilter()) {
      filters.from = this.fromFilter();
    }
    if (this.toFilter()) {
      filters.to = this.toFilter();
    }
    if (this.statusFilter() !== 'all') {
      filters.status = this.statusFilter() as FeedStatus;
    }
    return filters;
  }

  protected loadFeed(): void {
    // With no source or topic selected there is nothing meaningful to show;
    // skip the request and present an empty prompt instead.
    if (!this.canQuery()) {
      this.articles.set([]);
      this.total.set(0);
      this.loading.set(false);
      this.error.set(null);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.feedService.getFeed(this.buildFilters()).subscribe({
      next: (res) => {
        this.articles.set(res.items);
        this.total.set(res.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(extractErrorMessage(err, 'Could not load your feed.'));
      },
    });
  }

  private loadSources(): void {
    this.sourcesService.list().subscribe({
      next: (sources) => {
        this.sources.set(sources);
        this.selectedSources.set(sources.map((s) => s.id));
        this.onFilterChange();
      },
      error: () => this.sources.set([]),
    });
  }

  private loadTopics(): void {
    this.topicsService.list().subscribe({
      next: (topics) => {
        this.topics.set(topics);
        this.selectedTopics.set(topics.map((t) => t.keyword));
        this.onFilterChange();
      },
      error: () => this.topics.set([]),
    });
  }

  protected onSourcesChange(values: string[]): void {
    this.selectedSources.set(values);
    this.onFilterChange();
  }

  protected onTopicsChange(values: string[]): void {
    this.selectedTopics.set(values);
    this.onFilterChange();
  }

  /** Any filter change resets to page 1 and reloads. */
  protected onFilterChange(): void {
    this.page.set(1);
    this.loadFeed();
  }

  protected goToPage(target: number): void {
    if (target < 1 || target > this.totalPages() || target === this.page()) {
      return;
    }
    this.page.set(target);
    this.loadFeed();
  }

  protected refresh(): void {
    this.refreshing.set(true);
    this.refreshMessage.set(null);
    this.error.set(null);
    this.feedService.refresh().subscribe({
      next: (res) => {
        this.refreshing.set(false);
        this.refreshMessage.set(
          `Fetched ${res.fetched} item(s), added ${res.added} new article(s).`,
        );
        this.page.set(1);
        this.loadFeed();
      },
      error: (err: unknown) => {
        this.refreshing.set(false);
        this.error.set(extractErrorMessage(err, 'Refresh failed.'));
      },
    });
  }

  /** Optimistically apply an article interaction, reverting on failure. */
  protected onArticleAction(article: ArticleDto, patch: UpdateArticleRequest): void {
    const previous = this.articles();
    const previousTotal = this.total();
    const hidesFromView =
      patch.isHidden === true && this.statusFilter() !== 'hidden';
    const unhidesFromView =
      patch.isHidden === false && this.statusFilter() === 'hidden';

    if (hidesFromView || unhidesFromView) {
      this.articles.set(previous.filter((a) => a.id !== article.id));
      this.total.update((t) => Math.max(0, t - 1));
    } else {
      this.articles.set(
        previous.map((a) => (a.id === article.id ? { ...a, ...patch } : a)),
      );
    }

    this.feedService.updateArticle(article.id, patch).subscribe({
      next: (updated) => {
        // Keep authoritative interaction flags; ignore non-authoritative score echo.
        if (!hidesFromView && !unhidesFromView) {
          this.articles.set(
            this.articles().map((a) =>
              a.id === updated.id
                ? {
                    ...a,
                    isRead: updated.isRead,
                    isSaved: updated.isSaved,
                    isHidden: updated.isHidden,
                  }
                : a,
            ),
          );
        }
      },
      error: (err: unknown) => {
        this.articles.set(previous);
        this.total.set(previousTotal);
        this.error.set(extractErrorMessage(err, 'Could not update the article.'));
      },
    });
  }
}
