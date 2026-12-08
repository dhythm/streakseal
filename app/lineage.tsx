import Link from 'next/link';
import type { HabitLineage } from '../lib/types';

export function Lineage({ lineage }: { lineage: HabitLineage }) {
  return (
    <p className="detail">
      <Link href={`/users/${encodeURIComponent(lineage.fromUserId)}`}>
        {lineage.fromUserName}
      </Link>
      さんの「{lineage.fromHabitName}」を引き継いだ（{lineage.generation}代目）
      ／ 元の最長記録 {lineage.originalMaxStreak}周期
    </p>
  );
}
