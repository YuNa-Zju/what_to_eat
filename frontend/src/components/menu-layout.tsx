import { Users, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Mode } from '@/lib/types';
export function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="mode-switch" role="group" aria-label="用餐模式">
      {(['shared', 'local'] as const).map((value) => (
        <button key={value} aria-pressed={mode === value} onClick={() => onChange(value)}>
          {value === 'shared' ? <Users /> : <UserRound />}
          {value === 'shared' ? '我们聚餐' : '我自己吃'}
        </button>
      ))}
    </div>
  );
}
export function PageHeading({ title, accessory }: { title: string; accessory?: ReactNode }) {
  return (
    <div className="menu-heading">
      <h1>{title}</h1>
      {accessory}
    </div>
  );
}
