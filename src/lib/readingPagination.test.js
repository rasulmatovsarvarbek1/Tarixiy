import assert from 'node:assert/strict';
import test from 'node:test';
import { paginate } from './readingPagination.js';

test('50 ta rasm matn ishiga 4 sahifa ajratadi', () => {
  const pages = paginate(50, 20, 6, [0, 14, 30, 41]);
  assert.equal(pages.length, 4);
  assert.deepEqual(pages.map((page) => [page.a, page.end]), [
    [0, 14],
    [14, 28],
    [28, 42],
    [42, 50],
  ]);
  assert.deepEqual(pages.map((page) => page.top), [[0], [14], [30, 41], []]);
  assert.deepEqual(pages.map((page) => page.bottom), [[], [], [], []]);
});

test('oxirgi rasm oldingi sahifaning pastki zonasiga tushadi', () => {
  const pages = paginate(30, 20, 6, [0, 28]);
  assert.equal(pages.length, 3);
  assert.deepEqual(pages.map((page) => [page.a, page.end]), [
    [0, 14],
    [14, 28],
    [28, 30],
  ]);
  assert.deepEqual(pages.map((page) => page.top), [[0], [], []]);
  assert.deepEqual(pages.map((page) => page.bottom), [[], [28], []]);
});
