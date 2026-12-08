'use client';

import { LoginPrompt, useApp } from '../app-shell';
import { Review } from '../review';
import { ComparisonSection } from './comparison';

export default function ReviewPage() {
  const { me, range, selectRange, review } = useApp();
  if (me === undefined) return null;
  if (me === null) return <LoginPrompt />;

  return (
    <>
      <Review range={range} selectRange={selectRange} {...review} />
      <ComparisonSection key={me.id} />
    </>
  );
}
