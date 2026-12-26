import { Dice5, MapPin, MessagesSquare, Cloud } from 'lucide-react';
import { FormModal } from './dialogs';

const tips = [
  {
    icon: Dice5,
    title: '选一家，换换口味',
    text: '选好「我们聚餐」或「我自己吃」，再点「帮我选一家」。默认避开最近 5 家，偏好里可以调整家数和距离。抽选不会自动记账。',
  },
  {
    icon: MapPin,
    title: '把想吃的店留起来',
    text: '点爱心加入本机的想吃清单，去饭店页就能找到。点封面看大图，点铅笔修改资料。所有人共用同一份饭店目录。',
  },
  {
    icon: MessagesSquare,
    title: '记一顿，或写篇食记',
    text: '聚餐记录大家可见，花费填整桌总额。个人记录默认保存在本机。两种模式下发布的食记都会公开，可配 6 张照片。',
  },
  {
    icon: Cloud,
    title: '换设备也能接着用',
    text: '点顶部云朵获取个人同步码，在另一台设备输入，接着使用个人记录、避开家数、昵称和点赞。请妥善保管同步码。',
  },
];
export function Onboarding({ onClose }: { onClose: () => void }) {
  return (
    <FormModal title="使用教程" onClose={onClose}>
      {tips.map(({ icon: Icon, title, text }) => (
        <section key={title} className="flex gap-4 py-1">
          <Icon className="size-5 mt-0.5 text-primary shrink-0" />
          <div>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground leading-6">{text}</p>
          </div>
        </section>
      ))}
    </FormModal>
  );
}
