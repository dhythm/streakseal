'use client';

import { LoginPrompt, useApp } from '../app-shell';
import { Feed } from '../platform';

export default function FeedPage() {
  const { me, feed } = useApp();
  if (me === undefined) return null;
  if (me === null) return <LoginPrompt />;

  return <Feed data={feed} />;
}
