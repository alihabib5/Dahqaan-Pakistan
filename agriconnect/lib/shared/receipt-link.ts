/** Where the app opens a receipt: uploaded ones through the app (signed-in only), others as typed. */
export function receiptHref(link: string): string | null {
  const drive = /^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,})\//.exec(link);
  if (drive) return `/api/receipts/${drive[1] ?? ''}`;
  return /^https:\/\//.test(link) ? link : null;
}
