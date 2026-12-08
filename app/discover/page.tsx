'use client';

import { useApp } from '../app-shell';
import { Discover } from '../platform';

export default function DiscoverPage() {
  const { me, filters, refreshDiscover, items, discoverError, action } =
    useApp();

  return (
    <Discover
      filters={filters}
      changeFilters={refreshDiscover}
      items={items}
      error={discoverError}
      action={me ? action : undefined}
    />
  );
}
