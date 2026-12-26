import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Heart,
  Dice5,
  RotateCw,
  MapPin,
  ChevronDown,
  ChevronRight,
  ListFilter,
  LocateFixed,
  LoaderCircle,
  Search,
  Settings2,
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { FormModal } from './dialogs';
import { PlaceCard } from './place-card';
import { MenuDoodle } from './menu-doodle';
import { ModeSwitch } from './menu-layout';
import restaurantPlaceholder from '@/assets/restaurant-placeholder.svg?no-inline';
import { inspiration, searchPlaces, yuquan, shortAddress } from '@/lib/discovery';
import type { Wishlist } from '@/hooks/use-wishlist';
import type { MealWindow } from '@/lib/meals';
import { pickWeighted, restaurantPreferences } from '@/lib/preferences';
import { formatDistance, validLocation } from '@/lib/distance';
import { cn } from '@/lib/utils';
import type { Meal, Mode, Restaurant, RestaurantLocation } from '@/lib/types';

const noAdditionalWindows: MealWindow[] = [];

export function TodayPage({
  restaurants,
  meals,
  mode,
  size,
  additional = noAdditionalWindows,
  ready,
  visible = true,
  onMode,
  onRecord,
  onWindow,
  wishlist,
  onOpen,
  onAll,
}: {
  restaurants: Restaurant[];
  meals: Meal[];
  mode: Mode;
  size: number;
  additional?: MealWindow[];
  ready: boolean;
  visible?: boolean;
  onMode: (mode: Mode) => void;
  onRecord: (id?: string) => void;
  onAll: () => void;
  wishlist: Wishlist;
  onOpen: (id: string) => void;
  onWindow: (size: number) => Promise<void>;
}) {
  const [origin, setOrigin] = useState<RestaurantLocation | null>(null);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const locationRequest = useRef(0);
  const locationAbort = useRef<AbortController | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useMemo(
    () => restaurants.filter((r) => wishlist.ids.has(r.id)),
    [restaurants, wishlist.ids],
  );
  const onlyWishes = savedOnly && saved.length > 0;
  const choices = onlyWishes ? saved : restaurants;
  useEffect(() => {
    if (!saved.length) setSavedOnly(false);
  }, [saved.length]);
  const preferences = useMemo(
    () => restaurantPreferences(choices, meals, size, additional, origin),
    [choices, meals, size, additional, origin],
  );
  const { pool, excluded, byId, locatedCount, availableKey } = useMemo(() => {
    const pool = preferences.filter((row) => row.eligible);
    return {
      pool,
      excluded: preferences.filter((row) => !row.eligible),
      byId: new Map(preferences.map((row) => [row.id, row])),
      locatedCount: pool.filter((row) => validLocation(row.location)).length,
      availableKey: pool.map((row) => row.id).join(','),
    };
  }, [preferences]);
  const [roll, setRoll] = useState<string[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const shelf = useRef<HTMLElement>(null);
  const [showShelf, setShowShelf] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShowShelf(true);
          observer.disconnect();
        }
      },
      // Skip the shelf heading. Fetch covers when the row below it reaches the viewport.
      { root: document.getElementById('menu-pages'), rootMargin: '0px 0px -64px' },
    );
    observer.observe(shelf.current!);
    return () => observer.disconnect();
  }, []);
  const ideas = useMemo(() => {
    if (!showShelf) return [];
    const options = pool.length ? pool : choices;
    if (!origin) return inspiration(options);
    return [...(pool.length ? pool : preferences)].sort(
      (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
    );
  }, [pool, choices, preferences, origin, showShelf]);
  const batch = Array.from(
    { length: Math.min(ideas.length, 4) },
    (_, i) => ideas[(offset + i) % ideas.length],
  );
  const [panel, setPanel] = useState<'available' | 'excluded' | null>(null);
  const [search, setSearch] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    if (!visible) closeDistance();
    return () => {
      locationRequest.current++;
      locationAbort.current?.abort();
    };
  }, [visible]);
  useEffect(() => {
    if (!origin) return;
    // Do not keep using a departure point after the user has had time to move.
    const timer = setTimeout(() => setOrigin(null), 15 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [origin]);
  function closeDistance() {
    locationRequest.current++;
    locationAbort.current?.abort();
    setLocating(false);
    setDistanceOpen(false);
    setLocationError('');
  }
  async function locate() {
    if (locating) return;
    const request = ++locationRequest.current;
    locationAbort.current?.abort();
    const controller = new AbortController();
    locationAbort.current = controller;
    setLocating(true);
    setLocationError('');
    try {
      const { locateForRecommendation } = await import('@/lib/amap');
      if (request !== locationRequest.current) return;
      const point = await locateForRecommendation(controller.signal);
      if (request !== locationRequest.current) return;
      setOrigin(point);
      closeDistance();
    } catch (error) {
      if (request === locationRequest.current)
        setLocationError(error instanceof Error ? error.message : '定位失败，请重试');
    } finally {
      if (request === locationRequest.current) setLocating(false);
    }
  }
  useEffect(() => {
    setRoll(null);
    setChosen(null);
    setOffset(0);
  }, [mode, availableKey, onlyWishes, origin]);
  useEffect(() => {
    if (!visible) setRoll(null);
  }, [visible]);
  function draw() {
    if (roll) return;
    const result = pickWeighted(
      chosen && pool.length > 1 ? pool.filter((row) => row.id !== chosen) : pool,
    );
    if (!result) return;
    setChosen(result.id);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only the final row comes from the weighted draw. The rest are scenery.
    const start = Math.floor(Math.random() * pool.length);
    const names = Array.from({ length: 16 }, (_, i) => pool[(start + i) % pool.length].name);
    if (names.at(-1) === result.name && pool.length > 1) names.pop();
    setRoll(['', byId.get(chosen ?? '')?.name || '今天吃什么？', ...names, result.name, '']);
  }
  const selected = roll ? undefined : byId.get(chosen ?? '');
  const date = new Date();
  function summary() {
    if (!ready) return '正在准备今天的菜单…';
    if (!pool.length) {
      if (onlyWishes) return '想吃的店最近都吃过了，试试其他店吧。';
      return restaurants.length
        ? '最近都吃过了，去调整选餐偏好吧。'
        : '先添加一家饭店，开始选餐吧。';
    }
    return (
      <>
        <strong>{pool.length}</strong> 家可选
        <span className="pool-note">
          {excluded.length > 0 ? (
            <>
              已避开最近吃过的 <strong>{excluded.length}</strong> 家
            </>
          ) : (
            '按你的口味挑一家'
          )}
        </span>
        {origin && (
          <span className="origin-note">{origin === yuquan ? '玉泉附近优先' : '近处优先'}</span>
        )}
      </>
    );
  }
  const rows = panel ? searchPlaces(panel === 'excluded' ? excluded : pool, search) : [];
  return (
    <div className="choose-menu">
      <section className={'daily-special' + (selected ? ' has-pick' : '')} aria-label="今日推荐">
        <div className="menu-overline">
          <div className="menu-edition">
            <span>今日推荐</span>
            <time>
              {date.getMonth() + 1} 月 {date.getDate()} 日
            </time>
          </div>
          <div className="menu-choices">
            <ModeSwitch mode={mode} onChange={onMode} />
            {selected ? (
              <button className="clear-pick" onClick={() => setChosen(null)}>
                重新选餐
              </button>
            ) : (
              saved.length > 0 && (
                <button
                  className="wish-draw"
                  aria-pressed={onlyWishes}
                  onClick={() => setSavedOnly(!onlyWishes)}
                >
                  <Heart fill={onlyWishes ? 'currentColor' : 'none'} />
                  只抽想吃
                </button>
              )
            )}
          </div>
        </div>
        <div className="daily-content">
          {selected ? (
            <button
              className="result-photo"
              onClick={() => onOpen(selected.id)}
              aria-label={'查看' + selected.name + '详情'}
            >
              <img key={selected.id} src={selected.cover?.url || restaurantPlaceholder} alt="" />
            </button>
          ) : (
            <MenuDoodle active={visible} />
          )}
          <div className="hero-copy">
            <div className="hero-message" aria-live="polite" aria-atomic="true">
              {roll ? (
                <div className="rolling">
                  <span className="sr-only">正在抽选饭店</span>
                  <div className="reel-window" aria-hidden="true">
                    <div className="reel-strip" onAnimationEnd={() => setRoll(null)}>
                      {roll.map((name, i) => (
                        <div key={i}>{name}</div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : selected ? (
                <div className="result-copy" key={selected.id}>
                  <h1>
                    <button onClick={() => onOpen(selected.id)}>
                      {selected.name}
                      <ChevronRight />
                    </button>
                  </h1>
                  <p>
                    <MapPin />
                    {selected.distanceKm != null && (
                      <span>直线 {formatDistance(selected.distanceKm)} · </span>
                    )}
                    {shortAddress(selected.address)}
                  </p>
                </div>
              ) : (
                <>
                  <h1>
                    把下一顿，
                    <br />
                    交给
                    <span>
                      一点运气
                      <svg viewBox="0 0 194 16" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M3 11Q71 -2 191 9 Q105 5 25 15 L34 11Z" fill="currentColor" />
                      </svg>
                    </span>
                    。
                  </h1>
                  <p>{summary()}</p>
                </>
              )}
            </div>
            <div className="hero-actions">
              {roll ? (
                <>
                  <button className="draw-button" disabled>
                    <Dice5 className="dice-rolling" />
                    正在挑选
                  </button>
                  <button className="manual-button" onClick={() => setRoll(null)}>
                    跳过动画
                  </button>
                </>
              ) : selected ? (
                <>
                  <button className="draw-button" onClick={() => onRecord(selected.id)}>
                    <Check />
                    今天吃这家
                  </button>
                  {pool.length > 1 && (
                    <button className="manual-button" onClick={draw}>
                      <Dice5 />
                      再摇一次
                    </button>
                  )}
                </>
              ) : ready && !pool.length ? (
                onlyWishes ? (
                  <button className="draw-button" onClick={() => setSavedOnly(false)}>
                    从全部饭店选
                  </button>
                ) : (
                  <a href="#places" className="draw-button">
                    <MapPin />
                    去找饭店
                  </a>
                )
              ) : (
                <>
                  <button
                    className="draw-button"
                    disabled={!ready || !pool.length || locating}
                    onClick={draw}
                  >
                    <Dice5 />
                    帮我选一家
                  </button>
                  <button
                    className="manual-button"
                    disabled={!ready}
                    onClick={() => {
                      setSearch('');
                      setPanel('available');
                    }}
                  >
                    自己选一家 <ArrowRight />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="page-foot">
          <button
            className="see-shelf"
            onClick={() =>
              shelf.current?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
              })
            }
          >
            {origin ? '附近饭店' : onlyWishes ? '我的想吃' : '看看饭店'} <ChevronDown />
          </button>
          <button
            className="pref-button"
            aria-label="选餐偏好"
            title="选餐偏好"
            onClick={() => setOptionsOpen(true)}
            disabled={!ready || !!roll}
          >
            <Settings2 />
            <span>选餐偏好</span>
          </button>
        </div>
      </section>
      <section ref={shelf} aria-label="选餐灵感" className="inspiration">
        {showShelf && (
          <>
            <div className="shelf-heading">
              <h2>{origin ? '离得近的店' : onlyWishes ? '我的想吃' : '换个口味'}</h2>
              <div>
                {ideas.length > 4 && (
                  <button onClick={() => setOffset((offset + 4) % ideas.length)}>
                    <RotateCw />
                    换一批
                  </button>
                )}
                <a href="#places" onClick={onAll}>
                  全部饭店
                  <ChevronRight />
                </a>
              </div>
            </div>
            <div className="place-grid" key={offset}>
              {batch.map((r) => (
                <PlaceCard
                  key={r.id}
                  restaurant={r}
                  distance={byId.get(r.id)?.distanceKm}
                  wishlist={wishlist}
                  onOpen={onOpen}
                />
              ))}
              {!ready &&
                !batch.length &&
                [0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    aria-hidden="true"
                    className="aspect-[4/3] bg-muted rounded-2xl animate-pulse"
                  />
                ))}
            </div>
            {ready && !ideas.length && (
              <p className="menu-empty">添加饭店后，这里会展示可以尝试的店。</p>
            )}
          </>
        )}
      </section>
      {optionsOpen && (
        <FormModal title="这一顿，怎么选" onClose={() => setOptionsOpen(false)}>
          <div className="choose-options">
            <button
              onClick={() => {
                setOptionsOpen(false);
                setSearch('');
                setPanel('available');
              }}
            >
              <ListFilter className="size-5" />
              <span>候选饭店</span>
              <small>{pool.length} 家</small>
              <ArrowRight className="size-4" />
            </button>
            <button
              onClick={() => {
                setOptionsOpen(false);
                setSearch('');
                setPanel('excluded');
              }}
            >
              <span className="size-5 text-center" aria-hidden="true">
                ↺
              </span>
              <span>近期先换换口味</span>
              <small>{excluded.length} 家</small>
              <ArrowRight className="size-4" />
            </button>
            <button
              onClick={() => {
                setOptionsOpen(false);
                setSettingsOpen(true);
              }}
            >
              <Settings2 className="size-5" />
              <span>{mode === 'local' ? '个人窗口' : '聚餐窗口'}</span>
              <small>{size} 家</small>
              <ArrowRight className="size-4" />
            </button>
            <button
              onClick={() => {
                setOptionsOpen(false);
                setDistanceOpen(true);
              }}
            >
              <LocateFixed className="size-5" />
              <span>考虑距离</span>
              <small>{origin === yuquan ? '玉泉校区' : origin ? '当前位置' : '未开启'}</small>
              <ArrowRight className="size-4" />
            </button>
          </div>
        </FormModal>
      )}
      {distanceOpen && (
        <FormModal title="把距离也考虑进去" onClose={closeDistance}>
          <div className="space-y-5 py-2">
            <p className="text-sm leading-7 text-muted-foreground">
              近一些的饭店，机会稍多一点。仍以你的用餐喜好为主，最近吃过的继续避开。
            </p>
            <p className="text-xs leading-6 text-muted-foreground">
              按直线距离估算，未标位置的饭店保持原权重。起点只在本页保留 15 分钟。
            </p>
            {locatedCount ? (
              <p className="text-sm">{locatedCount} 家候选饭店已标位置</p>
            ) : (
              <p className="text-sm">
                候选饭店还没有位置，先去
                <a
                  href="#places"
                  onClick={closeDistance}
                  className="ml-1 text-primary underline underline-offset-4"
                >
                  标记饭店
                </a>
                。
              </p>
            )}
            {locationError && (
              <p role="alert" className="text-sm text-destructive">
                {locationError}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => void locate()}
                disabled={locating || !locatedCount}
                className="min-h-12 flex-1 gap-2"
              >
                {locating ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <LocateFixed className="size-4" />
                )}
                {locating ? '正在定位…' : origin ? '更新当前位置' : '使用当前位置'}
              </Button>
              <Button
                variant="outline"
                className="min-h-12 flex-1"
                disabled={!locatedCount}
                onClick={() => {
                  setOrigin(yuquan);
                  closeDistance();
                }}
              >
                从玉泉校区出发
              </Button>
              {origin && (
                <Button
                  variant="outline"
                  className="min-h-12"
                  onClick={() => {
                    setOrigin(null);
                    closeDistance();
                  }}
                >
                  不考虑距离
                </Button>
              )}
            </div>
          </div>
        </FormModal>
      )}
      {panel && (
        <FormModal
          title={panel === 'available' ? '今天的候选菜单' : '近期先换换口味'}
          description={
            panel === 'available'
              ? '右侧是首次抽选概率，点店名就能记一顿。'
              : '这些饭店暂时不参与抽选，仍可手动记一顿。'
          }
          onClose={() => setPanel(null)}
        >
          <div className="relative my-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              autoFocus
              placeholder="搜索饭店或地址"
              aria-label="搜索候选饭店"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="max-h-[50dvh] overflow-auto">
            {rows.map((row) => (
              <button
                key={row.id}
                className="candidate-row"
                onClick={() => {
                  setPanel(null);
                  onRecord(row.id);
                }}
              >
                <span>
                  <img
                    src={row.cover?.url || restaurantPlaceholder}
                    alt=""
                    loading="lazy"
                    className="size-11 object-cover rounded-xl"
                  />
                </span>
                <span>{row.name}</span>
                <span className="ml-auto flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
                  {row.distanceKm != null && <span>{formatDistance(row.distanceKm)}</span>}
                  <span>
                    {panel === 'available' ? `${(row.probability * 100).toFixed(1)}%` : '记一顿'}
                  </span>
                </span>
              </button>
            ))}
            {!rows.length && (
              <p className="py-10 text-center text-sm text-muted-foreground">没有匹配的饭店</p>
            )}
          </div>
        </FormModal>
      )}
      {settingsOpen && (
        <WindowDialog
          size={size}
          mode={mode}
          onClose={() => setSettingsOpen(false)}
          onSave={onWindow}
        />
      )}
    </div>
  );
}
function WindowDialog({
  size,
  mode,
  onClose,
  onSave,
}: {
  size: number;
  mode: Mode;
  onClose: () => void;
  onSave: (size: number) => Promise<void>;
}) {
  const [value, setValue] = useState(String(size));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <FormModal
      title={mode === 'shared' ? '聚餐窗口' : '个人窗口'}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const n = Number(value);
            if (!Number.isInteger(n) || n < 1 || n > 100) throw new Error('请输入 1–100 的整数');
            await onSave(n);
            onClose();
          } catch (e) {
            setError(e instanceof Error ? e.message : '保存失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block space-y-2 text-sm">
          避开最近几家饭店
          <Input
            type="number"
            min={1}
            max={100}
            step={1}
            required
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-2 min-h-12"
          />
        </label>
        <div className="flex gap-2">
          {[3, 5, 7, 10].map((n) => (
            <Button
              key={n}
              type="button"
              variant={Number(value) === n ? 'default' : 'outline'}
              className={cn('touch-button flex-1')}
              onClick={() => setValue(String(n))}
            >
              {n} 家
            </Button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button className="min-h-12 w-full" disabled={busy}>
          {busy ? '保存中…' : '保存设置'}
        </Button>
      </form>
    </FormModal>
  );
}
