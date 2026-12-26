import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  BookOpen,
  Plus,
  CheckCircle2,
  CloudOff,
  CalendarDays,
  MapPin,
  MessageCircle,
  RefreshCw,
  Utensils,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
const Composer = lazy(() => import('@/components/composer').then((m) => ({ default: m.Composer })));
import { ConfirmDialog, FormModal, MealDialog } from '@/components/dialogs';
import { LazyBoundary } from '@/components/lazy-boundary';
import { FeedPage } from '@/components/feed-page';
import { RestaurantsPage } from '@/components/restaurants-page';
import { TodayPage } from '@/components/today-page';
import { HistoryPage } from '@/components/history-page';
import { PersonalSyncButton } from '@/components/personal-sync-button';
import { useServerResources } from '@/hooks/use-server-resources';
import { refreshFeed } from '@/hooks/use-feed-query';
import { voteIdentity } from '@/lib/vote-identity';
import { BowlMark } from '@/components/food-art';
import { Onboarding } from '@/components/onboarding';
import { useWishlist } from '@/hooks/use-wishlist';
import { PlaceDialog } from '@/components/place-card';
import { api, json } from '@/lib/api';
import {
  addLocalMeal,
  updateLocal,
  subscribeLocal,
  getLocalSnapshot,
  getLocalError,
} from '@/lib/storage';
import { useVisualViewport } from '@/lib/viewport';
import { usePageNavigation } from '@/lib/page-navigation';
import { editLocalMeal, linkLocalPost, localPostIds } from '@/lib/meal-posts';
import { dataStore, useServerData, type ServerData } from '@/lib/data-store';
import { cn } from '@/lib/utils';
import type {
  ComposeSeed,
  Meal,
  Mode,
  Post,
  Restaurant,
  RestaurantInput,
  Settings,
  Rating,
  FeedScope,
} from '@/lib/types';

const tabs = [
  { id: 'choose', label: '选餐', icon: Utensils },
  { id: 'places', label: '找饭店', icon: MapPin },
  { id: 'feed', label: '饭友食记', icon: MessageCircle },
  { id: 'history', label: '用餐记录', icon: CalendarDays },
] as const;
const order = tabs.map((tab) => tab.id);
type Tab = (typeof tabs)[number]['id'];
function activeTab(): Tab {
  const value = location.hash.slice(1);
  return tabs.some((tab) => tab.id === value) ? (value as Tab) : 'choose';
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请稍后再试';
}

export default function App() {
  const [guideOpen, setGuideOpen] = useState(false);
  const { page: tab, visited, fromTop } = usePageNavigation(activeTab, order);
  const [mode, setMode] = useState<Mode>('shared');
  const restaurants = useServerData('restaurants');
  const sharedMeals = useServerData('meals');
  const settings = useServerData('settings');
  const local = useSyncExternalStore(subscribeLocal, getLocalSnapshot);
  const localError = useSyncExternalStore(subscribeLocal, getLocalError);
  const { ready, connectionError, refresh } = useServerResources();
  // Keep vote identity alive when the feed resets; health has established the visitor cookie.
  useEffect(() => {
    if (ready) return voteIdentity.subscribe(() => {});
  }, [ready]);
  const additional = useMemo(
    () => (mode === 'local' ? [{ meals: sharedMeals, size: settings.window_size }] : []),
    [mode, sharedMeals, settings.window_size],
  );
  const [notice, setNotice] = useState<{ text: string; error: boolean; retry?: () => void } | null>(
    null,
  );
  const [mealDialog, setMealDialog] = useState<{ initial: Meal } | null>(null);
  const [compose, setCompose] = useState<{ seed: ComposeSeed; edit?: Post } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);
  const [feedReset, setFeedReset] = useState(0);
  const [feedTarget, setFeedTarget] = useState<{ mode: Mode; id: string } | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const place = placeId ? restaurants.find((r) => r.id === placeId) : null;
  const feedScope = useMemo<FeedScope | null>(() => {
    if (!feedTarget) return null;
    const meal = (feedTarget.mode === 'local' ? local.meals : sharedMeals).find(
      (m) => m.id === feedTarget.id,
    );
    return meal ? { mode: feedTarget.mode, meal } : null;
  }, [feedTarget, local.meals, sharedMeals]);
  const [directoryReset, setDirectoryReset] = useState(0);
  const [feedRestaurant, setFeedRestaurant] = useState('');
  const notify = useCallback(
    (text: string, error = false, retry?: () => void) => setNotice({ text, error, retry }),
    [],
  );
  const report = useCallback((text: string) => notify(text, true), [notify]);
  useEffect(() => {
    if (localError) report(localError);
  }, [localError, report]);
  const wishlist = useWishlist(notify);
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useVisualViewport();

  function mealPatch(state: ServerData, meal: Meal): ServerData {
    return {
      ...state,
      meals: [...state.meals.filter((r) => r.id !== meal.id), meal],
      posts: Object.fromEntries(
        Object.entries(state.posts).map(([id, p]) => [
          id,
          p.shared_meal_id === meal.id
            ? {
                ...p,
                restaurant_id: meal.restaurant_id,
                eaten_on: meal.eaten_on,
                cost_cents: meal.cost_cents,
              }
            : p,
        ]),
      ),
    };
  }
  async function saveMeal(meal: Meal, targetMode: Mode = mode, initial?: Meal) {
    if (targetMode === 'local') {
      if (initial) await updateLocal((data) => editLocalMeal(data, initial, meal));
      else await addLocalMeal(meal);
    } else {
      await dataStore.mutate(
        `meal:${meal.id}`,
        (state) => mealPatch(state, meal),
        async () => {
          if (initial) {
            await api(`/meals/${meal.id}`, json('PUT', meal));
            return meal;
          }
          return api<Meal>('/meals', json('POST', meal));
        },
        (state, saved) => mealPatch(state, saved),
      );
      void refresh();
    }
    if (targetMode === 'shared') void refreshFeed();
    setMode(targetMode);
    notify('这顿饭，记下了。');
  }
  function deleteMeal(meal: Meal) {
    const targetMode = mode;
    setConfirm({
      title: '删除这顿饭的记录？',
      description: '用餐窗口会重新计算，已有分享保留。',
      action: async () => {
        if (targetMode === 'local')
          await updateLocal((data) => ({
            ...data,
            meals: data.meals.filter((r) => r.id !== meal.id),
          }));
        else {
          await dataStore.mutate(
            `meal:${meal.id}`,
            (state) => ({
              ...state,
              meals: state.meals.filter((r) => r.id !== meal.id),
              posts: Object.fromEntries(
                Object.entries(state.posts).map(([id, p]) => [
                  id,
                  p.shared_meal_id === meal.id ? { ...p, shared_meal_id: null } : p,
                ]),
              ),
            }),
            () => api(`/meals/${meal.id}`, { method: 'DELETE' }),
          );
          void refresh();
        }
        if (targetMode === 'shared') void refreshFeed();
        notify('已删除用餐记录');
      },
    });
  }
  async function saveWindow(window_size: number) {
    if (mode === 'local') await updateLocal((data) => ({ ...data, window_size }));
    else
      await dataStore.mutate(
        'settings',
        (state) => ({ ...state, settings: { window_size } }),
        () => api<Settings>('/settings', json('PUT', { window_size })),
        (state, saved) => ({ ...state, settings: saved }),
      );
    notify('最近用餐窗口已更新');
  }
  async function saveRestaurant(input: RestaurantInput, original?: Restaurant) {
    if (original) {
      await dataStore.mutate(
        `restaurant:${original.id}`,
        (state) => ({
          ...state,
          restaurants: state.restaurants.map((r) =>
            r.id === original.id
              ? {
                  ...r,
                  name: input.name,
                  ...(input.address !== undefined ? { address: input.address } : {}),
                  ...(input.location !== undefined ? { location: input.location } : {}),
                }
              : r,
          ),
        }),
        () => api(`/restaurants/${original.id}`, json('PUT', input)),
      );
    } else {
      const added = await api<Restaurant>('/restaurants', json('POST', input));
      dataStore.update((state) => ({ ...state, restaurants: [...state.restaurants, added] }));
    }
    await refresh();
    notify('饭店目录已更新');
  }
  function deletePost(post: Post) {
    setConfirm({
      title: '删除这条分享？',
      description: '用餐记录会保留，仍被其他分享或饭店封面使用的图片不会删除。',
      action: async () => {
        await dataStore.mutate(
          `post:${post.id}`,
          (state) => {
            const posts = { ...state.posts };
            delete posts[post.id];
            return { ...state, posts };
          },
          () => api(`/posts/${post.id}`, { method: 'DELETE' }),
        );
        void refreshFeed();
        notify('分享已删除');
      },
    });
  }
  async function created(post: Post, record: string, rating: Rating, localMeal?: Meal) {
    // The feed refetch uses the current voting identity, including after a connection switch.
    dataStore.update((state) => state);
    if (record === 'local')
      await addLocalMeal({
        id: post.id,
        restaurant_id: post.restaurant_id,
        eaten_on: post.eaten_on,
        created_at: post.created_at,
        rating,
        cost_cents: post.cost_cents ?? null,
        post_ids: [post.id],
      });
    if (localMeal) await updateLocal((data) => linkLocalPost(data, localMeal.id, post.id));
    await refreshFeed();
    if (record === 'local' || record === 'shared') setMode(record);
    setFeedTarget(null);
    setFeedRestaurant('');
    void refresh();
    setFeedReset((value) => value + 1);
    fromTop('feed');
    location.hash = 'feed';
    notify('分享已发布，让大家也尝尝这份好心情。');
  }
  function viewMealPosts(meal: Meal) {
    setFeedTarget({ id: meal.id, mode });
    setFeedRestaurant('');
    fromTop('feed');
    location.hash = 'feed';
  }
  function record(selected?: string) {
    setPlaceId(null);
    setCompose({ seed: { mode, selected, intent: 'record' } });
  }
  function showPosts(id: string) {
    setPlaceId(null);
    setFeedTarget(null);
    setFeedRestaurant(id);
    setFeedReset((n) => n + 1);
    fromTop('feed');
    location.hash = 'feed';
  }
  const navigation = (mobile: boolean) => (
    <nav
      aria-label={mobile ? '手机主导航' : '主导航'}
      className={mobile ? 'mobile-links' : 'top-links'}
    >
      {!mobile && (
        <div className="contents-title" aria-hidden="true">
          今日菜单
        </div>
      )}
      {tabs.map(({ id, label, icon: Icon }, index) => (
        <a
          key={id}
          href={'#' + id}
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => {
            if (tab === id) document.getElementById('menu-pages')?.scrollTo(0, 0);
          }}
        >
          {mobile ? <Icon /> : <span aria-hidden="true">0{index + 1}</span>}
          {label}
        </a>
      ))}
    </nav>
  );
  return (
    <>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only fixed left-4 top-4 z-[100] rounded bg-surface p-3 focus:not-sr-only"
      >
        跳到主要内容
      </a>
      <header className="masthead">
        <div className="masthead-inner">
          <a href="#choose" className="brand" aria-label="今天吃什么首页">
            <BowlMark />
            今天吃什么
          </a>
          <div className="top-actions">
            <PersonalSyncButton />
            <Button
              variant="ghost"
              size="icon"
              title="使用教程"
              aria-label="使用教程"
              onClick={() => setGuideOpen(true)}
            >
              <BookOpen />
              <span>使用教程</span>
            </Button>
            <Button
              className="new-meal"
              disabled={!ready || !restaurants.length}
              onClick={() => record()}
            >
              <Plus />
              记一顿
            </Button>
          </div>
        </div>
      </header>
      <div className="open-book">
        {navigation(false)}
        <div id="menu-pages" className="menu-pages">
          <main id="main" className="menu-content" data-page={tab} tabIndex={-1}>
            {connectionError && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-warning-border bg-warning p-4 text-sm text-warning-foreground"
              >
                <CloudOff className="size-4 shrink-0" />
                <span className="flex-1">云端暂时没有连上：{connectionError}</span>
                <Button variant="ghost" className="touch-button" onClick={() => void refresh()}>
                  <RefreshCw className="mr-2 size-4" />
                  重试
                </Button>
              </div>
            )}
            <div hidden={tab !== 'choose'} className="menu-page">
              {visited.has('choose') && (
                <TodayPage
                  restaurants={restaurants}
                  meals={mode === 'shared' ? sharedMeals : local.meals}
                  mode={mode}
                  size={mode === 'shared' ? settings.window_size : local.window_size}
                  ready={ready}
                  visible={tab === 'choose'}
                  additional={additional}
                  onMode={setMode}
                  onRecord={record}
                  onAll={() => {
                    fromTop('places');
                    setDirectoryReset((n) => n + 1);
                  }}
                  wishlist={wishlist}
                  onOpen={setPlaceId}
                  onWindow={saveWindow}
                />
              )}
            </div>
            <div hidden={tab !== 'history'} className="menu-page">
              {visited.has('history') && (
                <HistoryPage
                  restaurants={restaurants}
                  meals={mode === 'shared' ? sharedMeals : local.meals}
                  mode={mode}
                  onMode={setMode}
                  onRecord={() => setCompose({ seed: { mode, intent: 'record' } })}
                  onEdit={(initial) => setMealDialog({ initial })}
                  onDelete={deleteMeal}
                  onShare={(meal) => setCompose({ seed: { mode, meal } })}
                  onViewPosts={viewMealPosts}
                />
              )}
            </div>
            <div hidden={tab !== 'places'} className="menu-page">
              {visited.has('places') && (
                <RestaurantsPage
                  key={directoryReset}
                  restaurants={restaurants}
                  ready={ready}
                  visible={tab === 'places'}
                  wishlist={wishlist}
                  onOpen={setPlaceId}
                  onSave={saveRestaurant}
                />
              )}
            </div>
            <div hidden={tab !== 'feed'} className="menu-page">
              {visited.has('feed') && ready && (
                <FeedPage
                  key={feedScope ? feedScope.mode + feedScope.meal.id : feedReset}
                  initialRestaurant={feedRestaurant}
                  scope={feedScope}
                  onClearScope={() => setFeedTarget(null)}
                  onBack={() => {
                    setFeedTarget(null);
                    setFeedRestaurant('');
                    location.hash = 'history';
                  }}
                  restaurants={restaurants}
                  visible={tab === 'feed'}
                  onCompose={(selected) => setCompose({ seed: feedScope || { mode, selected } })}
                  onEdit={(edit) => {
                    const localMeal = local.meals.find((meal) =>
                      localPostIds(meal).includes(edit.id),
                    );
                    setCompose({
                      seed: localMeal ? { mode: 'local', meal: localMeal } : { mode },
                      edit,
                    });
                  }}
                  onDelete={deletePost}
                  onError={report}
                />
              )}
              {!ready && (
                <p className="py-16 text-center text-muted-foreground">
                  {connectionError ? '连接恢复后就能看到大家的分享。' : '正在连接大家的餐桌…'}
                </p>
              )}
            </div>
          </main>
        </div>
      </div>
      {navigation(true)}
      {place && (
        <PlaceDialog
          restaurant={place}
          wishlist={wishlist}
          onRecord={record}
          onPosts={showPosts}
          onClose={() => setPlaceId(null)}
        />
      )}
      {notice && (
        <div
          role={notice.error ? 'alert' : 'status'}
          className={cn(
            'fixed bottom-24 left-4 right-4 z-[60] flex items-center gap-3 rounded-xl border bg-surface p-4 shadow-lg sm:left-auto sm:max-w-md md:bottom-6',
            notice.error ? 'border-destructive/30 text-destructive' : 'text-primary',
          )}
        >
          {!notice.error && <CheckCircle2 className="size-5 shrink-0" />}
          <p className="flex-1 text-sm leading-6">{notice.text}</p>
          <Button
            variant="ghost"
            size="icon"
            className="touch-button shrink-0"
            aria-label="关闭提示"
            onClick={() => setNotice(null)}
          >
            <X className="size-4" />
          </Button>
        </div>
      )}
      {mealDialog && (
        <MealDialog
          restaurants={restaurants}
          mode={mode}
          initial={mealDialog.initial}
          onClose={() => setMealDialog(null)}
          onSave={(meal) => saveMeal(meal, mode, mealDialog.initial)}
        />
      )}
      {compose && (
        <LazyBoundary
          fallback={
            <FormModal title="编辑器暂时没有打开" onClose={() => setCompose(null)}>
              <p className="text-sm text-muted-foreground">请刷新页面后重试。</p>
              <Button onClick={() => location.reload()}>刷新页面</Button>
            </FormModal>
          }
        >
          <Suspense
            fallback={
              <FormModal title="正在打开编辑器" onClose={() => setCompose(null)}>
                <p role="status" className="text-sm text-muted-foreground">
                  正在打开…
                </p>
                <Button variant="ghost" onClick={() => setCompose(null)}>
                  取消
                </Button>
              </FormModal>
            }
          >
            <Composer
              restaurants={restaurants}
              seed={compose.seed}
              edit={compose.edit}
              onClose={() => setCompose(null)}
              onCreated={created}
              onRecord={(meal, targetMode) => saveMeal(meal, targetMode)}
              onEdited={async () => {
                dataStore.update((state) => state);
                await refreshFeed();
                notify('分享已更新');
              }}
            />
          </Suspense>
        </LazyBoundary>
      )}
      {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} />}
      {guideOpen && <Onboarding onClose={() => setGuideOpen(false)} />}
    </>
  );
}
