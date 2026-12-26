import { useId, type ReactNode } from 'react';
import { RestaurantSelect } from './restaurant-select';
import { DatePicker } from './ui/date-picker';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { MealRating } from './meal-rating';
import type { Restaurant, Rating } from '@/lib/types';

export function MealFields({
  restaurants,
  restaurant,
  date,
  cost,
  onRestaurant,
  onDate,
  onCost,
  disabled = false,
  linked = false,
  rating = null,
  onRating,
  children,
}: {
  children?: ReactNode;
  restaurants: Restaurant[];
  restaurant: string;
  date: string;
  cost: string;
  onRestaurant: (value: string) => void;
  onDate: (value: string) => void;
  onCost: (value: string) => void;
  disabled?: boolean;
  linked?: boolean;
  rating?: Rating;
  onRating?: (value: Rating) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-5">
      {linked && <p className="text-xs text-muted-foreground">已关联用餐</p>}
      <div className="meal-basics">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${id}-restaurant`}>吃了哪家</Label>
          <RestaurantSelect
            id={`${id}-restaurant`}
            restaurants={restaurants}
            value={restaurant}
            onChange={onRestaurant}
            disabled={disabled || linked}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${id}-date`}>用餐日期</Label>
          <DatePicker
            id={`${id}-date`}
            label="用餐日期"
            value={date}
            onChange={onDate}
            disabled={disabled || linked}
          />
        </div>
      </div>
      {children}
      <div className="space-y-2">
        <Label htmlFor={`${id}-cost`}>
          本次总花费 <span className="font-normal text-muted-foreground">· 可选</span>
        </Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-3 text-muted-foreground">¥</span>
          <Input
            id={`${id}-cost`}
            inputMode="decimal"
            value={cost}
            maxLength={12}
            placeholder="0.00"
            autoComplete="off"
            className="min-h-11 pl-8"
            disabled={disabled || linked}
            onChange={(event) => onCost(event.target.value)}
          />
        </div>
      </div>
      {onRating && <MealRating value={rating} onChange={onRating} disabled={disabled} />}
    </div>
  );
}
