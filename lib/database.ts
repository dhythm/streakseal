import { PGlite } from '@electric-sql/pglite';
import { randomBytes } from 'node:crypto';
import { eq, getTableColumns, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { initialData } from './domain';
import { actorId } from './auth';
import { defaultUsers } from './seed';
import * as schema from './schema';
import type { Capsule, Database, PeriodRecords, Session } from './types';

type Transaction = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0];

async function load(tx: Transaction): Promise<Database> {
  const state = Object.fromEntries(
    (await tx.select().from(schema.appState)).map(({ key, value }) => [
      key,
      value,
    ]),
  );
  if (
    typeof state.dayOffset !== 'number' ||
    typeof state.settledDate !== 'string'
  )
    throw new Error('デモ時計を読み込めません。');
  const habits = (
    await tx.select().from(schema.habits).orderBy(schema.habits.position)
  ).map(
    ({
      id,
      name,
      createdDate,
      frequency,
      weekdays,
      lineage,
      archived,
      graduatedAt,
      seasonMonth,
      previousSeasonMonths,
      freezeGrantStreaks,
      ownerId,
      visibility,
      category,
    }): Database['habits'][number] => ({
      ownerId: ownerId ?? 'me',
      visibility: visibility ?? 'public',
      category: category ?? 'その他',
      id,
      name,
      createdDate,
      frequency,
      ...(weekdays !== null && { weekdays }),
      ...(lineage !== null && { lineage }),
      ...(archived !== null && { archived }),
      ...(graduatedAt !== null && { graduatedAt }),
      ...(seasonMonth !== null && { seasonMonth }),
      ...(previousSeasonMonths !== null && { previousSeasonMonths }),
      freezeGrantStreaks,
    }),
  );
  const records = (): PeriodRecords =>
    Object.fromEntries(habits.map(({ id }) => [id, new Set<string>()]));
  const checkins = records(),
    freezes = records(),
    repairs = records(),
    prechecks = records();
  for (const row of await tx
    .select()
    .from(schema.checkins)
    .orderBy(schema.checkins.periodKey)) {
    if (row.checked) checkins[row.habitId].add(row.periodKey);
    if (row.viaFreeze) freezes[row.habitId].add(row.periodKey);
    if (row.viaRepair) repairs[row.habitId].add(row.periodKey);
    if (row.viaAdvance) prechecks[row.habitId].add(row.periodKey);
  }
  const capsules = (
    await tx.select().from(schema.capsules).orderBy(schema.capsules.position)
  ).map((row): Capsule => {
    const {
      id,
      habitId,
      kind,
      title,
      body,
      authorName,
      createdDate,
      openedDate,
      authorType,
      hintRevealed,
      targetDate,
      onTrack,
    } = row;
    const common = {
      id,
      habitId,
      title,
      body,
      authorName,
      createdDate,
      openedDate,
      ...(authorType !== null && { authorType }),
      ...(row.photo !== null && { photo: row.photo }),
      ...(row.extraConditions !== null && {
        extraConditions: row.extraConditions,
      }),
      ...(row.graduationRecord !== null && {
        graduationRecord: row.graduationRecord,
      }),
      ...(row.replyToId !== null && { replyToId: row.replyToId }),
      ...(row.recipientId !== null && { recipientId: row.recipientId }),
      ...(hintRevealed !== null && { hintRevealed }),
    };
    if (kind === 'group')
      return {
        ...common,
        kind,
        groupMembers: row.groupMembers!,
        groupDays: row.groupDays!,
        openDate: row.openDate,
      };
    return kind === 'milestone'
      ? {
          ...common,
          kind,
          milestoneTarget: row.milestoneTarget!,
          openDate: null,
        }
      : {
          ...common,
          kind,
          openDate: row.openDate!,
          ...(targetDate !== null && { targetDate }),
          ...(onTrack !== null && { onTrack }),
          ...(row.repairLockedPeriod !== null && {
            repairLockedPeriod: row.repairLockedPeriod,
          }),
        };
  });
  const wallets = Object.fromEntries(
    (await tx.select().from(schema.wallet)).map(
      ({ userId, ...balance }) => [userId, balance] as const,
    ),
  );
  const ticketLogs: Database['ticketLogs'] = {};
  for (const { userId, date, ticket, action, label } of await tx
    .select()
    .from(schema.walletLog)
    .orderBy(schema.walletLog.position))
    (ticketLogs[userId] ??= []).push({
      date,
      ticket,
      label,
      ...(action !== null && { action }),
    });
  const gachaLogs: Database['gachaLogs'] = {};
  for (const { userId, date, prize } of await tx
    .select()
    .from(schema.gachaHistory)
    .orderBy(schema.gachaHistory.position))
    (gachaLogs[userId] ??= []).push({ date, prize });
  const supportRequests = (
    await tx
      .select()
      .from(schema.supportRequests)
      .orderBy(schema.supportRequests.position)
  ).map(({ token, habitId, note, createdDate, status, capsuleId }) => ({
    token,
    habitId,
    note,
    createdDate,
    capsuleId,
    ...(status !== null && { status }),
  }));
  const users = await tx
    .select({
      id: schema.users.id,
      name: schema.users.name,
      bio: schema.users.bio,
    })
    .from(schema.users)
    .orderBy(schema.users.position);
  if (!users.length) {
    users.push(...defaultUsers());
    await tx
      .insert(schema.users)
      .values(users.map((user, position) => ({ ...user, position })));
  }
  return {
    users,
    currentUserId: 'me',
    notifications: (
      await tx
        .select()
        .from(schema.notifications)
        .orderBy(schema.notifications.position)
    ).map(({ id, userId, type, text, date, read, habitId }) => ({
      id,
      userId,
      type,
      text,
      date,
      read,
      ...(habitId !== null && { habitId }),
    })),
    accounts: (
      await tx.select().from(schema.accounts).orderBy(schema.accounts.position)
    ).map(({ id, userId, providerId, accountId, createdAt }) => ({
      id,
      userId,
      providerId,
      accountId,
      createdAt,
    })),
    sessions: (
      await tx.select().from(schema.sessions).orderBy(schema.sessions.position)
    ).map(({ token, userId, expiresAt, createdAt }): Session => ({
      token,
      userId,
      expiresAt,
      createdAt,
    })),
    follows: await tx
      .select()
      .from(schema.follows)
      .orderBy(schema.follows.followerId, schema.follows.followeeId),
    cheers: (
      await tx
        .select()
        .from(schema.cheers)
        .orderBy(
          schema.cheers.position,
          schema.cheers.habitId,
          schema.cheers.fromUserId,
        )
    ).map(({ habitId, fromUserId, date, comment }) => ({
      habitId,
      fromUserId,
      date,
      ...(comment !== null && { comment }),
    })),
    dayOffset: state.dayOffset,
    settledDate: state.settledDate,
    habits,
    capsules,
    checkins,
    freezes,
    repairs,
    prechecks,
    wallets,
    ticketLogs,
    gachaLogs,
    supportRequests,
  };
}

function rows(data: Database) {
  const ordered = <Item>(items: Item[]) =>
    items.map((item, position) => ({ ...item, position }));
  const newestFirst = <Item>(items: Item[]) =>
    items.map((item, index) => ({ ...item, position: index - items.length }));
  const userLogs = <Item>(logs: Record<string, Item[]>) =>
    Object.entries(logs).flatMap(([userId, items]) =>
      newestFirst(items).map((item) => ({ ...item, userId })),
    );
  return {
    habits: ordered(data.habits),
    users: ordered(data.users),
    accounts: ordered(data.accounts),
    sessions: ordered(data.sessions),
    follows: data.follows,
    cheers: ordered(data.cheers),
    notifications: newestFirst(data.notifications),
    capsules: ordered(data.capsules).map(
      ({ recipientId, replyToId, ...capsule }) => ({
        ...capsule,
        ...(capsule.kind === 'group' && {
          group_members: capsule.groupMembers,
          group_days: capsule.groupDays,
        }),
        reply_to_id: replyToId,
        recipient_id: recipientId,
      }),
    ),
    supportRequests: newestFirst(data.supportRequests),
    checkins: data.habits.flatMap(({ id: habitId }) =>
      [
        ...new Set([
          ...data.checkins[habitId],
          ...data.freezes[habitId],
          ...data.repairs[habitId],
          ...data.prechecks[habitId],
        ]),
      ].map((periodKey) => ({
        habitId,
        periodKey,
        checked: data.checkins[habitId].has(periodKey),
        viaFreeze: data.freezes[habitId].has(periodKey),
        viaRepair: data.repairs[habitId].has(periodKey),
        viaAdvance: data.prechecks[habitId].has(periodKey),
      })),
    ),
    wallet: Object.entries(data.wallets).map(([userId, balance]) => ({
      ...balance,
      userId,
    })),
    walletLog: userLogs(data.ticketLogs),
    gachaHistory: userLogs(data.gachaLogs),
    appState: [
      { key: 'dayOffset', value: data.dayOffset },
      { key: 'settledDate', value: data.settledDate },
    ],
  };
}
type Rows = ReturnType<typeof rows>;

async function sync<Table extends PgTable>(
  tx: Transaction,
  table: Table,
  keys: (keyof Table['$inferInsert'] & string)[],
  before: Table['$inferInsert'][],
  after: Table['$inferInsert'][],
) {
  const keyOf = (row: Table['$inferInsert']) =>
    JSON.stringify(keys.map((key) => row[key]));
  const old = new Map(before.map((row) => [keyOf(row), JSON.stringify(row)]));
  const changed = after.filter((row) => {
    const key = keyOf(row);
    const previous = old.get(key);
    old.delete(key);
    return previous !== JSON.stringify(row);
  });
  const keyColumns = keys.map((key) => sql.identifier(key));
  if (old.size) {
    const removed = before.filter((row) => old.has(keyOf(row)));
    await tx.execute(
      sql`delete from ${table} using jsonb_populate_recordset(null::${table}, ${JSON.stringify(removed)}::jsonb) as removed where ${sql.join(
        keyColumns.map((column) => sql`${table}.${column} = removed.${column}`),
        sql` and `,
      )}`,
    );
  }
  if (changed.length) {
    const updates = Object.values(getTableColumns(table))
      .filter((col) => !keys.some((key) => key === col.name))
      .map(
        (col) =>
          sql`${sql.identifier(col.name)} = excluded.${sql.identifier(col.name)}`,
      );
    await tx.execute(
      sql`insert into ${table} select * from jsonb_populate_recordset(null::${table}, ${JSON.stringify(changed)}::jsonb) on conflict (${sql.join(keyColumns, sql`, `)}) ${updates.length ? sql`do update set ${sql.join(updates, sql`, `)}` : sql`do nothing`}`,
    );
  }
}

async function save(tx: Transaction, before: Rows | undefined, after: Rows) {
  await sync(
    tx,
    schema.notifications,
    ['id'],
    before?.notifications ?? [],
    after.notifications,
  );
  await sync(tx, schema.users, ['id'], before?.users ?? [], after.users);
  await sync(
    tx,
    schema.accounts,
    ['id'],
    before?.accounts ?? [],
    after.accounts,
  );
  await sync(
    tx,
    schema.sessions,
    ['token'],
    before?.sessions ?? [],
    after.sessions,
  );
  await sync(
    tx,
    schema.follows,
    ['followerId', 'followeeId'],
    before?.follows ?? [],
    after.follows,
  );
  await sync(
    tx,
    schema.cheers,
    ['habitId', 'fromUserId'],
    before?.cheers ?? [],
    after.cheers,
  );
  await sync(tx, schema.habits, ['id'], before?.habits ?? [], after.habits);
  await sync(
    tx,
    schema.checkins,
    ['habitId', 'periodKey'],
    before?.checkins ?? [],
    after.checkins,
  );
  await sync(
    tx,
    schema.capsules,
    ['id'],
    before?.capsules ?? [],
    after.capsules,
  );
  await sync(
    tx,
    schema.supportRequests,
    ['token'],
    before?.supportRequests ?? [],
    after.supportRequests,
  );
  await sync(tx, schema.wallet, ['userId'], before?.wallet ?? [], after.wallet);
  await sync(
    tx,
    schema.walletLog,
    ['userId', 'position'],
    before?.walletLog ?? [],
    after.walletLog,
  );
  await sync(
    tx,
    schema.gachaHistory,
    ['userId', 'position'],
    before?.gachaHistory ?? [],
    after.gachaHistory,
  );
  await sync(
    tx,
    schema.appState,
    ['key'],
    before?.appState ?? [],
    after.appState,
  );
}

async function connect() {
  const dir = process.env.STREAKSEAL_DATA_DIR;
  const client = new PGlite(
    dir === 'memory://' ? undefined : dir || './.pglite',
  );
  const db = drizzle(client);
  try {
    const backupKey = await db.transaction(async (tx) => {
      for (const statement of schema.ddl) await tx.execute(statement);
      if (
        !(
          await tx
            .select({ key: schema.appState.key })
            .from(schema.appState)
            .limit(1)
        ).length
      )
        await save(tx, undefined, rows(initialData()));
      const key = 'promiseBackupKey';
      await tx
        .insert(schema.appState)
        .values({ key, value: randomBytes(32).toString('hex') })
        .onConflictDoNothing();
      const [row] = await tx
        .select()
        .from(schema.appState)
        .where(eq(schema.appState.key, key));
      return Buffer.from(String(row.value), 'hex');
    });
    return { db, backupKey };
  } catch (error) {
    await client.close();
    throw error;
  }
}
declare global {
  var __streaksealConnection: ReturnType<typeof connect> | undefined;
}

export async function transact<Result>(
  operation: (data: Database, backupKey: Buffer) => Result,
) {
  const { db, backupKey } = await (globalThis.__streaksealConnection ??=
    connect().catch((error) => {
      globalThis.__streaksealConnection = undefined;
      throw error;
    }));
  return db.transaction(async (tx) => {
    const data = await load(tx);
    const actor = actorId();
    if (actor !== undefined) data.currentUserId = actor ?? '';
    const before = structuredClone(rows(data));
    const result = operation(data, backupKey);
    await save(tx, before, rows(data));
    return result;
  });
}

export async function closeDatabase() {
  const db = await globalThis.__streaksealConnection;
  await db?.db.$client.close();
  globalThis.__streaksealConnection = undefined;
}
