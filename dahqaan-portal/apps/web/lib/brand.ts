import 'server-only';
import { BrandSchema, type Brand } from '@dahqaan/shared';
import { cache } from 'react';
import { apiGet } from './api';

/** Brand and display settings, fetched once per request. */
export const getBrand = cache(async (): Promise<Brand | null> => {
  const res = await apiGet('/public/brand', BrandSchema);
  return res.ok ? res.data : null;
});

export const formatDateTime = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(
    new Date(iso),
  );
