import { Raw } from 'typeorm';

/** Matches times from `from` up to, but not including, `to`. */
export function between(from?: Date, to?: Date) {
  if (!from && !to) return undefined;
  return Raw(
    (column) =>
      [from && `${column} >= :from`, to && `${column} < :to`]
        .filter(Boolean)
        .join(' AND '),
    { from, to },
  );
}
