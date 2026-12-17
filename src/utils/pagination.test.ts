import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTotalPages,
  getPageRange,
  getVisiblePageNumbers,
  resolvePageSize,
} from './pagination.ts';

test('resolvePageSize detects exact server page size on page 1 when total exceeds returned items', () => {
  assert.equal(resolvePageSize(1, 20, 55, 20), 20);
  assert.equal(resolvePageSize(1, 25, 80, 20), 25);
  assert.equal(resolvePageSize(3, 15, 55, 20), 20);
});

test('computeTotalPages returns 1 when collection fits within page limit and > 1 when it exceeds', () => {
  assert.equal(computeTotalPages(12, 12, 1, 20), 1);
  assert.equal(computeTotalPages(0, 0, 1, 20), 1);
  assert.equal(computeTotalPages(47, 20, 1, 20), 3);
  assert.equal(computeTotalPages(47, 7, 3, 20), 3);
});

test('getPageRange computes displayed item indices accurately', () => {
  assert.deepEqual(getPageRange(1, 20, 47, 20), { start: 1, end: 20, total: 47 });
  assert.deepEqual(getPageRange(3, 7, 47, 20), { start: 41, end: 47, total: 47 });
  assert.deepEqual(getPageRange(1, 0, 0, 20), { start: 0, end: 0, total: 0 });
});

test('getVisiblePageNumbers returns compact page tokens with ellipses for large collections', () => {
  assert.deepEqual(getVisiblePageNumbers(1, 3), [1, 2, 3]);
  assert.deepEqual(getVisiblePageNumbers(1, 12), [1, 2, 3, 4, 'ellipsis', 12]);
  assert.deepEqual(getVisiblePageNumbers(6, 12), [1, 'ellipsis', 5, 6, 7, 'ellipsis', 12]);
  assert.deepEqual(getVisiblePageNumbers(12, 12), [1, 'ellipsis', 9, 10, 11, 12]);
});
