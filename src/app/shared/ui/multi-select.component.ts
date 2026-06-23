import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

export interface MultiSelectOption {
  value: string;
  label: string;
}

/**
 * Compact dropdown multi-select: a trigger button summarizing the selection,
 * and a panel with Select all / Clear plus a checkbox per option. Selection is
 * owned by the parent (signal in / event out). Closes on outside click or Escape.
 */
@Component({
  selector: 'app-multi-select',
  templateUrl: './multi-select.component.html',
  styleUrl: './multi-select.component.scss',
  host: {
    class: 'multi-select',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class MultiSelectComponent {
  readonly label = input.required<string>();
  readonly options = input.required<MultiSelectOption[]>();
  readonly selected = input.required<string[]>();
  readonly emptyText = input('None');
  readonly selectedChange = output<string[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);

  protected readonly selectedSet = computed(() => new Set(this.selected()));

  protected readonly summary = computed(() => {
    const total = this.options().length;
    const count = this.selected().length;
    if (total > 0 && count === total) return `All (${total})`;
    if (count === 0) return this.emptyText();
    return `${count} of ${total}`;
  });

  protected toggleOpen(): void {
    this.open.update((o) => !o);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected isSelected(value: string): boolean {
    return this.selectedSet().has(value);
  }

  protected toggle(value: string): void {
    const next = new Set(this.selected());
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    this.selectedChange.emit([...next]);
  }

  protected selectAll(): void {
    this.selectedChange.emit(this.options().map((o) => o.value));
  }

  protected clear(): void {
    this.selectedChange.emit([]);
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}
