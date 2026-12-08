import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Capsule } from './types';

export function backupCapsules(
  capsules: Capsule[],
  key: Buffer,
  privateHabitIds: Set<string>,
) {
  const protect = (capsule: Capsule) =>
    capsule.kind === 'group' ||
    capsule.recipientId ||
    (capsule.kind === 'graduation' && privateHabitIds.has(capsule.habitId));
  const protectedCapsules = capsules.flatMap((capsule, index) =>
    protect(capsule) ? [{ index, capsule }] : [],
  );
  if (!protectedCapsules.length) return { capsules };
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(protectedCapsules), 'utf8'),
    cipher.final(),
  ]);
  return {
    capsules: capsules.filter((capsule) => !protect(capsule)),
    sealedPromises: Buffer.concat([
      nonce,
      cipher.getAuthTag(),
      ciphertext,
    ]).toString('base64'),
  };
}

export function restoreCapsules(
  capsules: unknown,
  sealed: unknown,
  key: Buffer,
): unknown {
  if (sealed === undefined) return capsules;
  try {
    if (!Array.isArray(capsules) || typeof sealed !== 'string')
      throw new Error();
    const bytes = Buffer.from(sealed, 'base64');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      bytes.subarray(0, 12),
    );
    decipher.setAuthTag(bytes.subarray(12, 28));
    const decoded = Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]);
    const restored = [...capsules];
    for (const { index, capsule } of JSON.parse(decoded.toString('utf8')))
      restored.splice(index, 0, capsule);
    return restored;
  } catch {
    throw Object.assign(
      new Error('この環境では約束カプセルのバックアップを復元できません。'),
      { status: 400 },
    );
  }
}
