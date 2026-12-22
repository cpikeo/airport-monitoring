import React from 'react';

interface CardViewProps<T> {
  items: T[];
  rowKey: (item: T) => string;
  renderCard: (item: T) => React.ReactNode;
  gridClassName?: string;
}

export function CardView<T>({
  items,
  rowKey,
  renderCard,
  gridClassName = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5',
}: CardViewProps<T>) {
  return (
    <div data-testid="card-view-grid" className={gridClassName}>
      {items.map((item) => (
        <React.Fragment key={rowKey(item)}>{renderCard(item)}</React.Fragment>
      ))}
    </div>
  );
}
