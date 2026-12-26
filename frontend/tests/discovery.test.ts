import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPlaces, shortAddress, inspiration } from '../src/lib/discovery.ts';
import { editLocalMeal } from '../src/lib/meal-posts.ts';
import type { Restaurant, LocalData, Meal } from '../src/lib/types.ts';

const places: Restaurant[] = [
  { id: 'a', name: '小馆', address: '浙江省杭州市西湖区教工路24号' },
  {
    id: 'b',
    name: 'ＫＦＣ',
    address: '杭州市西湖区浙江大学玉泉校区',
    cover: { id: '1', url: '/k' },
  },
  { id: 'c', name: '一碗捞面', address: '玉泉路', cover: { id: '2', url: '/m' } },
  { id: 'd', name: '玉泉面馆' },
];

test('directory matches address, normalizes width and ranks name matches first', () => {
  assert.deepEqual(
    searchPlaces(places, '教 工 24').map((r) => r.id),
    ['a'],
  );
  assert.deepEqual(
    searchPlaces(places, 'kfc').map((r) => r.id),
    ['b'],
  );
  assert.deepEqual(
    searchPlaces(places, '玉泉').map((r) => r.id),
    ['d', 'c', 'b'],
  );
  assert.deepEqual(searchPlaces(places, '  '), places);
  assert.deepEqual(searchPlaces(places, '不匹配'), []);
});
test('short addresses keep house numbers and campus landmarks', () => {
  assert.equal(shortAddress(places[0].address), '教工路24号');
  assert.equal(
    shortAddress('浙江省杭州市西湖区浙大路38号浙江大学玉泉校区，玉泉校医院对面'),
    '玉泉校区 · 玉泉校医院对面',
  );
  assert.equal(shortAddress(null), '地址待补充');
  assert.equal(shortAddress('西溪路418号（玉泉北门）'), '西溪路418号（玉泉北门）');
});
test('photo suggestions keep every eligible venue exactly once without changing the pool', () => {
  const ids = places.map((r) => r.id);
  const rows = inspiration(places);
  assert.deepEqual(
    rows.map((r) => r.id),
    ['c', 'b', 'a', 'd'],
  );
  assert.deepEqual(
    places.map((r) => r.id),
    ids,
  );
  assert.deepEqual(inspiration([]), []);
});
const initial: Meal = {
  id: 'm',
  restaurant_id: 'a',
  eaten_on: '2026-04-30',
  created_at: 1,
  rating: null,
  cost_cents: null,
};
const data: LocalData = {
  version: 1,
  window_size: 3,
  meals: [{ ...initial, cost_cents: 500, post_ids: ['p'] }],
};
test('local meal editing preserves a concurrent cost and post link', () => {
  const next = editLocalMeal(data, initial, { ...initial, rating: 1 });
  assert.deepEqual(next.meals, [{ ...initial, cost_cents: 500, rating: 1, post_ids: ['p'] }]);
  assert.equal(data.meals[0].rating, null);
});
test('reject conflicting fields or a deleted record instead of reporting success', () => {
  assert.throws(() => editLocalMeal(data, initial, { ...initial, cost_cents: 700 }), /修改/);
  assert.throws(() => editLocalMeal({ ...data, meals: [] }, initial, initial), /删除/);
});
