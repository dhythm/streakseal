export const photos = [
  { path: '/photos/photo-1.svg', label: '風景' },
  { path: '/photos/photo-2.svg', label: '食事' },
  { path: '/photos/photo-3.svg', label: '運動' },
] as const;

export function isPhoto(value: unknown): value is string {
  return photos.some(({ path }) => path === value);
}
