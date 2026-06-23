import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TopicsService } from '../../core/topics.service';
import { AuthService } from '../../core/auth.service';
import { extractErrorMessage } from '../../core/http-error.util';
import { Topic } from '../../shared/models';

@Component({
  selector: 'app-topics',
  imports: [ReactiveFormsModule],
  templateUrl: './topics.component.html',
  styleUrl: './topics.component.scss',
})
export class TopicsComponent {
  private readonly fb = inject(FormBuilder);
  private readonly topicsService = inject(TopicsService);
  private readonly auth = inject(AuthService);

  protected readonly topics = signal<Topic[]>([]);
  protected readonly loading = signal(false);
  protected readonly listError = signal<string | null>(null);

  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());

  protected readonly hideUnmatched = computed(
    () => this.auth.currentUser()?.hideUnmatched ?? false,
  );
  protected readonly prefSaving = signal(false);
  protected readonly prefError = signal<string | null>(null);

  protected readonly addForm = this.fb.nonNullable.group({
    keyword: ['', [Validators.required, Validators.maxLength(100)]],
  });

  constructor() {
    this.load();
    // Ensure the preference reflects the latest server value.
    if (!this.auth.currentUser()) {
      this.auth.loadMe().subscribe({ error: () => undefined });
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.listError.set(null);
    this.topicsService.list().subscribe({
      next: (topics) => {
        this.topics.set(topics);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.listError.set(extractErrorMessage(err, 'Could not load your topics.'));
      },
    });
  }

  protected addTopic(): void {
    this.addError.set(null);
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    this.adding.set(true);
    this.topicsService.create(this.addForm.getRawValue()).subscribe({
      next: (topic) => {
        this.adding.set(false);
        this.topics.update((list) => [...list, topic]);
        this.addForm.reset();
      },
      error: (err: unknown) => {
        this.adding.set(false);
        this.addError.set(extractErrorMessage(err, 'Could not add that keyword.'));
      },
    });
  }

  protected removeTopic(topic: Topic): void {
    this.setBusy(topic.id, true);
    this.topicsService.remove(topic.id).subscribe({
      next: () => {
        this.setBusy(topic.id, false);
        this.topics.update((list) => list.filter((t) => t.id !== topic.id));
      },
      error: (err: unknown) => {
        this.setBusy(topic.id, false);
        this.listError.set(extractErrorMessage(err, 'Could not remove the keyword.'));
      },
    });
  }

  protected onHideUnmatchedChange(value: boolean): void {
    this.prefError.set(null);
    this.prefSaving.set(true);
    this.topicsService.updatePreferences(value).subscribe({
      next: (res) => {
        this.prefSaving.set(false);
        this.auth.setCurrentUser(res.user);
      },
      error: (err: unknown) => {
        this.prefSaving.set(false);
        this.prefError.set(extractErrorMessage(err, 'Could not save your preference.'));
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
