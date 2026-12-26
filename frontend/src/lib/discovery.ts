import type { Restaurant, RestaurantLocation } from './types.ts';
import { matchScore } from './search.ts';

// AMap POI B023B02GYJ, same starting point on the map and in distance preferences.
export const yuquan: RestaurantLocation = {
  lng: 120.122946,
  lat: 30.263776,
  coordinate_system: 'gcj02',
};

export function shortAddress(address?: string | null) {
  return (
    address
      ?.replace(/^(浙江省)?杭州市(西湖区|拱墅区)?(翠苑街道)?/, '')
      .replace(/^浙大路38号浙江大学玉泉校区内?，?(玉泉校区)?/, '玉泉校区 · ')
      .replace(/^学院路77号黄龙国际(万科)?中心/, '黄龙国际中心 ')
      .replace(/[（(].*(地铁站|步行).*$/, '')
      .replace(/ · $/, '')
      .trim() ||
    address ||
    '地址待补充'
  );
}
export function searchPlaces<T extends Restaurant>(rows: T[], query: string) {
  if (!query.trim()) return rows;
  return rows
    .map((row) => ({
      row,
      score: Math.min(matchScore(row.name, query), matchScore(row.address || '', query) + 4),
    }))
    .filter(({ score }) => Number.isFinite(score))
    .sort((a, b) => a.score - b.score)
    .map(({ row }) => row);
}

// Mix different kinds of food on the first shelf. This never changes draw weights.
export function inspiration(rows: Restaurant[]) {
  const photos = rows.filter((r) => r.cover);
  const picks = new Set<Restaurant>();
  for (const kind of [
    /刺身|日料/,
    /火锅|冒菜|麻辣|串串/,
    /捞面|米线|拌面/,
    /烤肉|牛排|牛肉|牛[\u4e00-\u9fff]/,
  ]) {
    const match = photos.find((r) => kind.test(r.name) && !picks.has(r));
    if (match) picks.add(match);
  }
  return [...new Set([...picks, ...photos, ...rows])];
}
