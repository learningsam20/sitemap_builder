import type { ReactNode } from 'react';

interface Props {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: Props) {
  return (
    <div className="empty-state fade-in">
      <div className="empty-state-icon">{icon}</div>
      <div>
        <div className="empty-state-title">{title}</div>
        <p className="empty-state-description">{description}</p>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
