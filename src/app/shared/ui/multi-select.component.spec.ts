import { TestBed } from '@angular/core/testing';
import { MultiSelectComponent, MultiSelectOption } from './multi-select.component';

const OPTIONS: MultiSelectOption[] = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];

function setup(selected: string[]) {
  const fixture = TestBed.createComponent(MultiSelectComponent);
  fixture.componentRef.setInput('label', 'Sources');
  fixture.componentRef.setInput('options', OPTIONS);
  fixture.componentRef.setInput('selected', selected);
  const emitted: string[][] = [];
  fixture.componentInstance.selectedChange.subscribe((v) => emitted.push(v));
  fixture.detectChanges();
  const cmp = fixture.componentInstance as unknown as {
    summary: () => string;
    selectAll: () => void;
    clear: () => void;
    toggle: (v: string) => void;
  };
  return { fixture, cmp, emitted };
}

describe('MultiSelectComponent', () => {
  it('summarizes the selection count', () => {
    expect(setup(['a']).cmp.summary()).toBe('1 of 2');
    expect(setup(['a', 'b']).cmp.summary()).toBe('All (2)');
    expect(setup([]).cmp.summary()).toBe('None');
  });

  it('selectAll emits every option value', () => {
    const { cmp, emitted } = setup([]);
    cmp.selectAll();
    expect(emitted.at(-1)).toEqual(['a', 'b']);
  });

  it('clear emits an empty selection', () => {
    const { cmp, emitted } = setup(['a', 'b']);
    cmp.clear();
    expect(emitted.at(-1)).toEqual([]);
  });

  it('toggle adds and removes a single value', () => {
    const { fixture, cmp, emitted } = setup(['a']);
    cmp.toggle('b');
    expect(emitted.at(-1)).toEqual(['a', 'b']);
    // The parent owns the selection; apply the new value, then remove one.
    fixture.componentRef.setInput('selected', ['a', 'b']);
    fixture.detectChanges();
    cmp.toggle('a');
    expect(emitted.at(-1)).toEqual(['b']);
  });
});
