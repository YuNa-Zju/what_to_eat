import { formatDistance } from '@/lib/distance';
import { ChevronRight, Heart, MapPin, Pencil, Plus, MessagesSquare } from 'lucide-react';
import { Button } from './ui/button';
import { FormModal } from './dialogs';
import restaurantPlaceholder from '@/assets/restaurant-placeholder.svg?no-inline';
import { shortAddress } from '@/lib/discovery';
import type { Restaurant } from '@/lib/types';
import type { Wishlist } from '@/hooks/use-wishlist';

type PlaceProps = { restaurant: Restaurant; wishlist: Wishlist };
function SavePlace({ restaurant: r, wishlist }: PlaceProps) {
  const saved = wishlist.ids.has(r.id);
  return (
    <button
      className="save-place"
      aria-pressed={saved}
      title={saved ? '从本机想吃清单移除' : '加入本机想吃清单'}
      aria-label={(saved ? '取消想吃' : '想吃') + r.name}
      onClick={() => wishlist.toggle(r.id)}
    >
      <Heart fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  );
}
export function PlaceCard({
  restaurant: r,
  wishlist,
  onOpen,
  onEdit,
  onPreview,
  distance,
}: PlaceProps & {
  onOpen: (id: string) => void;
  onEdit?: () => void;
  distance?: number | null;
  onPreview?: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <article className="place-card">
      <button
        className="place-image"
        data-zoom={!!onPreview && !!r.cover}
        aria-label={
          onPreview
            ? r.cover
              ? '查看' + r.name + '的照片'
              : '为' + r.name + '添加照片'
            : '了解' + r.name
        }
        onClick={(e) => (onPreview ? onPreview(e.currentTarget) : onOpen(r.id))}
      >
        <img src={r.cover?.url || restaurantPlaceholder} alt="" loading="lazy" decoding="async" />
      </button>
      <SavePlace restaurant={r} wishlist={wishlist} />
      <div className="place-meta">
        <button className="place-name" onClick={() => onOpen(r.id)}>
          <strong>{r.name}</strong>
          <span>
            <MapPin />
            <span title={r.address || undefined}>
              {distance != null ? formatDistance(distance) + ' · ' : ''}
              {shortAddress(r.address)}
            </span>
          </span>
        </button>
        {onEdit ? (
          <button
            className="edit-place"
            title="编辑饭店"
            aria-label={'编辑' + r.name + '的资料'}
            onClick={onEdit}
          >
            <Pencil />
          </button>
        ) : (
          <ChevronRight aria-hidden="true" className="card-next" />
        )}
      </div>
    </article>
  );
}
export function PlaceDialog({
  restaurant: r,
  wishlist,
  onRecord,
  onPosts,
  onClose,
}: PlaceProps & {
  onRecord: (id: string) => void;
  onPosts: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <FormModal title={r.name} onClose={onClose}>
      <div className="place-detail">
        <img alt={r.cover ? r.name + '的照片' : ''} src={r.cover?.url || restaurantPlaceholder} />
        <SavePlace restaurant={r} wishlist={wishlist} />
      </div>
      <p className="flex gap-2 text-sm leading-6 text-muted-foreground">
        <MapPin className="size-4 mt-1 shrink-0" />
        {r.address || '地址待补充'}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" className="min-h-11 gap-2" onClick={() => onPosts(r.id)}>
          <MessagesSquare />
          看看食记
        </Button>
        <Button className="min-h-11 gap-2" onClick={() => onRecord(r.id)}>
          <Plus />
          记一顿
        </Button>
      </div>
    </FormModal>
  );
}
