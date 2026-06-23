import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SourcesService } from '../../core/sources.service';
import { extractErrorMessage } from '../../core/http-error.util';
import { Source } from '../../shared/models';

@Component({
  selector: 'app-sources',
  imports: [ReactiveFormsModule],
  templateUrl: './sources.component.html',
  styleUrl: './sources.component.scss',
})
export class SourcesComponent {
  private readonly fb = inject(FormBuilder);
  private readonly sourcesService = inject(SourcesService);

  protected readonly sources = signal<Source[]>([]);
  protected readonly loading = signal(false);
  protected readonly listError = signal<string | null>(null);

  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);

  // Tracks ids currently mutating so the row controls can disable.
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());

  protected readonly addForm = this.fb.nonNullable.group({
    url: ['', [Validators.required]],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.listError.set(null);
    this.sourcesService.list().subscribe({
      next: (sources) => {
        this.sources.set(sources);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.listError.set(extractErrorMessage(err, 'Could not load your sources.'));
      },
    });
  }

  protected addSource(): void {
    this.addError.set(null);
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    this.adding.set(true);
    this.sourcesService.create(this.addForm.getRawValue()).subscribe({
      next: (source) => {
        this.adding.set(false);
        this.sources.update((list) => [source, ...list]);
        this.addForm.reset();
      },
      error: (err: unknown) => {
        this.adding.set(false);
        this.addError.set(extractErrorMessage(err, 'Could not add that feed.'));
      },
    });
  }

  protected toggleActive(source: Source): void {
    this.setBusy(source.id, true);
    this.sourcesService.update(source.id, { isActive: !source.isActive }).subscribe({
      next: (updated) => {
        this.setBusy(source.id, false);
        this.sources.update((list) =>
          list.map((s) => (s.id === updated.id ? updated : s)),
        );
      },
      error: (err: unknown) => {
        this.setBusy(source.id, false);
        this.listError.set(extractErrorMessage(err, 'Could not update the source.'));
      },
    });
  }

  protected saveTitle(source: Source, title: string): void {
    const trimmed = title.trim();
    if (trimmed.length === 0 || trimmed === source.title) {
      return;
    }
    this.setBusy(source.id, true);
    this.sourcesService.update(source.id, { title: trimmed }).subscribe({
      next: (updated) => {
        this.setBusy(source.id, false);
        this.sources.update((list) =>
          list.map((s) => (s.id === updated.id ? updated : s)),
        );
      },
      error: (err: unknown) => {
        this.setBusy(source.id, false);
        this.listError.set(extractErrorMessage(err, 'Could not rename the source.'));
      },
    });
  }

  protected removeSource(source: Source): void {
    this.setBusy(source.id, true);
    this.sourcesService.remove(source.id).subscribe({
      next: () => {
        this.setBusy(source.id, false);
        this.sources.update((list) => list.filter((s) => s.id !== source.id));
      },
      error: (err: unknown) => {
        this.setBusy(source.id, false);
        this.listError.set(extractErrorMessage(err, 'Could not delete the source.'));
      },
    });
  }

  protected isBusy(id: string): boolean {
    return this.busyIds().has(id);
  }

  private setBusy(id: string, busy: boolean): void {
    this.busyIds.update((set) => {
      const next = new Set(set);
      if (busy) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }
}
