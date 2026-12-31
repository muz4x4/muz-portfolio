// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { whatHolds, watchTyping } from './resting';
import { createStore } from './store';

type Arguments = Parameters<typeof whatHolds>;
const steps = createStore<{ past: unknown[]; undone: unknown[] }>({ past: [], undone: [] });
const saveProblem = createStore<string | null>(null);
const workspace = createStore({ mode: 'real' });
const setupStep = createStore<number | 'done'>('done');
const held = () => whatHolds(workspace as unknown as Arguments[0], { steps, saveProblem } as unknown as Arguments[1], setupStep);

beforeAll(watchTyping);
beforeEach(() => {
  steps.set({ past: [], undone: [] });
  saveProblem.set(null);
  workspace.set({ mode: 'real' });
  setupStep.set('done');
  document.body.innerHTML = '';
  location.hash = '#/insights-setup';
});

function type(box: HTMLInputElement, value: string): void {
  box.focus();
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.blur();
}

it('is not held by a box that opened with something in it, only by what the user puts there', () => {
  const box = document.createElement('input');
  box.type = 'time';
  box.value = '04:15';
  document.body.append(box);
  expect(held()).toBeNull();
  box.focus();
  expect(held()).toBe('typing');
  box.blur();
  expect(held()).toBeNull();
  type(box, '05:00');
  expect(held()).toBe('typing');
  type(box, '04:15');
  expect(held()).toBeNull();
});

it('is held by a box that was filled without being reached', () => {
  const box = document.createElement('textarea');
  document.body.append(box);
  box.value = 'Filled in';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  expect(held()).toBe('typing');
});

it.each(['<div role="alertdialog"></div>', '<div aria-busy="true"></div>', '<input name="password">'])('is held for a moment by %s', (html) => {
  document.body.innerHTML = html;
  expect(held()).toBe('moment');
});

it('is held while something could be undone, is not saved, or is not the user’s own data', () => {
  steps.set({ past: [], undone: [1] });
  expect(held()).toBe('undo');
  saveProblem.set('No room');
  expect(held()).toBe('unsaved');
  workspace.set({ mode: 'demo' });
  expect(held()).toBe('moment');
});

it('is not held by a slider that was moved, but is by a part of a screen that holds work', () => {
  const slider = document.createElement('input');
  slider.type = 'range';
  document.body.append(slider);
  type(slider, '40');
  slider.focus();
  expect(held()).toBeNull();
  document.body.innerHTML = '<div data-holds-work></div>';
  expect(held()).toBe('screen');
});
