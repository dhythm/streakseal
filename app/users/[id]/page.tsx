import { notFound } from 'next/navigation';
import { withActor } from '../../../lib/auth';
import store from '../../../lib/store';
import { object } from '../../../lib/validation';
import Profile from './profile';

export const dynamic = 'force-dynamic';

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initial = await withActor(null, () => store.userProfile(id)).catch(
    (error: unknown) => {
      if (object(error) && error.status === 404) notFound();
      throw error;
    },
  );
  return <Profile key={id} initial={initial} />;
}
