import test from 'node:test';
import assert from 'node:assert/strict';
import { AppIcons } from '../design-system/icons';
import { buildPaginationTokens } from '../components/common/PaginationBar';
import { resolveSortAndPaginate } from './useViewMode';

test('resolveSortAndPaginate keeps consistent sorting, pagination, and totals across view modes', () => {
  const sample = [
    { id: '1', time: '2026-12-18 10:00' },
    { id: '2', time: '2026-12-18 12:00' },
    { id: '3', time: '2026-12-18 09:00' },
    { id: '4', time: '2026-12-18 11:00' },
    { id: '5', time: '2026-12-18 13:00' },
  ];

  const descPage1 = resolveSortAndPaginate({
    data: sample,
    sortDir: 'desc',
    sortGetter: (r) => r.time,
    page: 1,
    pageSize: 3,
  });
  assert.deepEqual(
    descPage1.pagedData.map((r) => r.id),
    ['5', '2', '4']
  );
  assert.equal(descPage1.totalPages, 2);
  assert.equal(descPage1.rangeStart, 1);
  assert.equal(descPage1.rangeEnd, 3);

  const descPage2 = resolveSortAndPaginate({
    data: sample,
    sortDir: 'desc',
    sortGetter: (r) => r.time,
    page: 2,
    pageSize: 3,
  });
  assert.deepEqual(
    descPage2.pagedData.map((r) => r.id),
    ['1', '3']
  );
  assert.equal(descPage2.rangeStart, 4);
  assert.equal(descPage2.rangeEnd, 5);

  const clamped = resolveSortAndPaginate({
    data: sample,
    sortDir: null,
    page: 99,
    pageSize: 10,
  });
  assert.equal(clamped.safePage, 1);
  assert.equal(clamped.pagedData.length, 5);
});

test('unified view mode icons exist in AppIcons registry', () => {
  assert.ok(AppIcons.listView);
  assert.ok(AppIcons.cardView);
});

test('buildPaginationTokens generates compact ranges and ellipses cleanly', () => {
  assert.deepEqual(buildPaginationTokens(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildPaginationTokens(1, 12), [1, 2, 'ellipsis-right', 12]);
  assert.deepEqual(buildPaginationTokens(6, 12), [1, 'ellipsis-left', 5, 6, 7, 'ellipsis-right', 12]);
  assert.deepEqual(buildPaginationTokens(12, 12), [1, 'ellipsis-left', 11, 12]);
});
