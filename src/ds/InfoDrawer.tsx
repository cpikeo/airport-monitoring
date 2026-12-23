import type { ReactNode } from 'react';
import { Drawer } from './overlay';
import { Kv, Section } from './ui';
import { Button } from './ui';

export interface InfoSection { title: string; items?: [string, ReactNode][]; cols?: 1 | 2 | 3; content?: ReactNode; extra?: ReactNode }
export function InfoDrawer({ eyebrow, title, status, description, sections, actions, onClose, size = 'md' }: {
  eyebrow?: ReactNode; title: ReactNode; status?: ReactNode; description?: ReactNode; sections: InfoSection[]; actions?: ReactNode; onClose: () => void; size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <Drawer eyebrow={eyebrow} title={title} status={status} description={description} size={size} onClose={onClose}
      footer={<><Button onClick={onClose}>关闭</Button>{actions}</>}>
      {sections.map((s) => (
        <Section key={s.title} title={s.title} extra={s.extra}>
          {s.items && <Kv items={s.items} cols={s.cols ?? 2} />}
          {s.content}
        </Section>
      ))}
    </Drawer>
  );
}
