import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from 'drizzle-orm/pg-core';
import type {
  AppNotification,
  AuthProvider,
  Capsule,
  GroupCapsule,
  Database,
  Frequency,
  HabitLineage,
  Prize,
  Ticket,
  Visibility,
  Category,
} from './types';

const position = () => integer().notNull();
export const users = pgTable('users', {
  id: text().primaryKey(),
  position: position(),
  name: text().notNull(),
  bio: text().notNull(),
});
export const accounts = pgTable('accounts', {
  id: text().primaryKey(),
  position: position(),
  userId: text()
    .notNull()
    .references(() => users.id),
  providerId: text().$type<AuthProvider>().notNull(),
  accountId: text().notNull(),
  createdAt: text().notNull(),
});
export const sessions = pgTable('sessions', {
  token: text().primaryKey(),
  position: position(),
  userId: text().notNull(),
  expiresAt: text().notNull(),
  createdAt: text().notNull(),
});
export const follows = pgTable(
  'follows',
  { followerId: text().notNull(), followeeId: text().notNull() },
  (table) => [primaryKey({ columns: [table.followerId, table.followeeId] })],
);
export const notifications = pgTable('notifications', {
  id: text().primaryKey(),
  position: position(),
  userId: text().notNull(),
  type: text().$type<AppNotification['type']>().notNull(),
  text: text().notNull(),
  date: text().notNull(),
  read: boolean().notNull(),
  habitId: text(),
});
export const habits = pgTable('habits', {
  seasonMonth: text(),
  previousSeasonMonths: jsonb().$type<string[]>(),
  lineage: jsonb().$type<HabitLineage>(),
  ownerId: text(),
  visibility: text().$type<Visibility>(),
  category: text().$type<Category>(),
  id: text().primaryKey(),
  position: position(),
  name: text().notNull(),
  frequency: text().$type<Frequency>().notNull(),
  weekdays: jsonb().$type<number[]>(),
  createdDate: text().notNull(),
  archived: boolean(),
  graduatedAt: text(),
  freezeGrantStreaks: jsonb().$type<unknown[]>().notNull(),
});
const habitId = () =>
  text()
    .notNull()
    .references(() => habits.id);
export const cheers = pgTable(
  'cheers',
  {
    habitId: habitId(),
    fromUserId: text().notNull(),
    date: text().notNull(),
    comment: text(),
    position: position(),
  },
  (table) => [primaryKey({ columns: [table.habitId, table.fromUserId] })],
);
export const checkins = pgTable(
  'checkins',
  {
    habitId: habitId(),
    periodKey: text().notNull(),
    checked: boolean().notNull(),
    viaFreeze: boolean().notNull(),
    viaRepair: boolean().notNull().default(false),
    viaAdvance: boolean().notNull(),
  },
  (table) => [primaryKey({ columns: [table.habitId, table.periodKey] })],
);
export const capsules = pgTable('capsules', {
  groupMembers: jsonb('group_members').$type<GroupCapsule['groupMembers']>(),
  groupDays: integer('group_days'),
  replyToId: text('reply_to_id').references((): AnyPgColumn => capsules.id),
  recipientId: text('recipient_id').references(() => users.id),
  id: text().primaryKey(),
  habitId: habitId(),
  position: position(),
  kind: text().$type<Capsule['kind']>().notNull(),
  title: text().notNull(),
  body: text().notNull(),
  photo: text(),
  createdDate: text().notNull(),
  openDate: text(),
  openedDate: text(),
  milestoneTarget: bigint({ mode: 'number' }),
  authorType: text().$type<NonNullable<Capsule['authorType']>>(),
  authorName: text().notNull(),
  hintRevealed: boolean(),
  targetDate: text(),
  onTrack: boolean(),
  repairLockedPeriod: text(),
  extraConditions: jsonb().$type<NonNullable<Capsule['extraConditions']>>(),
  graduationRecord: jsonb().$type<NonNullable<Capsule['graduationRecord']>>(),
});
const balance = () => bigint({ mode: 'number' }).notNull();
export const wallet = pgTable('wallet', {
  userId: text().primaryKey(),
  spins: balance(),
  freeze: balance(),
  advance: balance(),
  hint: balance(),
});
export const walletLog = pgTable(
  'wallet_log',
  {
    userId: text().notNull(),
    position: integer().notNull(),
    date: text().notNull(),
    ticket: text().$type<Ticket>().notNull(),
    action: text().$type<'gain' | 'use'>(),
    label: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.position] })],
);
export const gachaHistory = pgTable(
  'gacha_history',
  {
    userId: text().notNull(),
    position: integer().notNull(),
    date: text().notNull(),
    prize: text().$type<Prize>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.position] })],
);
export const supportRequests = pgTable('support_requests', {
  token: text().primaryKey(),
  habitId: habitId(),
  position: position(),
  note: text().notNull(),
  createdDate: text().notNull(),
  status: text().$type<'pending' | 'fulfilled'>(),
  capsuleId: text(),
});
export const appState = pgTable('app_state', {
  key: text().primaryKey(),
  value: jsonb().$type<Database['dayOffset' | 'settledDate']>().notNull(),
});

export const ddl = [
  sql`CREATE TABLE IF NOT EXISTS notifications (id text PRIMARY KEY, position integer NOT NULL, "userId" text NOT NULL, type text NOT NULL, text text NOT NULL, date text NOT NULL, read boolean NOT NULL, "habitId" text)`,
  sql`CREATE TABLE IF NOT EXISTS habits (id text PRIMARY KEY, position integer NOT NULL, name text NOT NULL, frequency text NOT NULL, "createdDate" text NOT NULL, archived boolean, "freezeGrantStreaks" jsonb NOT NULL)`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS "ownerId" text`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS visibility text`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS category text`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS weekdays jsonb`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS lineage jsonb`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS "graduatedAt" text`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS "seasonMonth" text`,
  sql`ALTER TABLE habits ADD COLUMN IF NOT EXISTS "previousSeasonMonths" jsonb`,
  sql`CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, position integer NOT NULL, name text NOT NULL, bio text NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS accounts (id text PRIMARY KEY, position integer NOT NULL, "userId" text NOT NULL REFERENCES users DEFERRABLE INITIALLY DEFERRED, "providerId" text NOT NULL, "accountId" text NOT NULL, "createdAt" text NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, position integer NOT NULL, "userId" text NOT NULL, "expiresAt" text NOT NULL, "createdAt" text NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS follows ("followerId" text NOT NULL, "followeeId" text NOT NULL, PRIMARY KEY ("followerId", "followeeId"))`,
  sql`CREATE TABLE IF NOT EXISTS cheers ("habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, "fromUserId" text NOT NULL, date text NOT NULL, PRIMARY KEY ("habitId", "fromUserId"))`,
  sql`ALTER TABLE cheers ADD COLUMN IF NOT EXISTS comment text, ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0`,
  sql`CREATE TABLE IF NOT EXISTS checkins ("habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, "periodKey" text NOT NULL, checked boolean NOT NULL, "viaFreeze" boolean NOT NULL, "viaAdvance" boolean NOT NULL, PRIMARY KEY ("habitId", "periodKey"))`,
  sql`CREATE TABLE IF NOT EXISTS capsules (id text PRIMARY KEY, "habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, position integer NOT NULL, kind text NOT NULL, title text NOT NULL, body text NOT NULL, "createdDate" text NOT NULL, "openDate" text, "openedDate" text, "milestoneTarget" bigint, "authorType" text, "authorName" text NOT NULL, "hintRevealed" boolean, "targetDate" text, "onTrack" boolean)`,
  sql`ALTER TABLE checkins ADD COLUMN IF NOT EXISTS "viaRepair" boolean NOT NULL DEFAULT false`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS "repairLockedPeriod" text`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS "extraConditions" jsonb`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS photo text`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS group_members jsonb`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS group_days integer`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS "graduationRecord" jsonb`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS recipient_id text REFERENCES users DEFERRABLE INITIALLY DEFERRED`,
  sql`ALTER TABLE capsules ADD COLUMN IF NOT EXISTS reply_to_id text REFERENCES capsules DEFERRABLE INITIALLY DEFERRED`,
  sql`CREATE TABLE IF NOT EXISTS wallet ("userId" text PRIMARY KEY, spins bigint NOT NULL, "freeze" bigint NOT NULL, advance bigint NOT NULL, hint bigint NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS wallet_log ("userId" text NOT NULL, position integer NOT NULL, date text NOT NULL, ticket text NOT NULL, action text, label text NOT NULL, PRIMARY KEY ("userId", position))`,
  sql`CREATE TABLE IF NOT EXISTS gacha_history ("userId" text NOT NULL, position integer NOT NULL, date text NOT NULL, prize text NOT NULL, PRIMARY KEY ("userId", position))`,
  sql`DO $$ BEGIN
    IF EXISTS (SELECT FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'wallet' AND column_name = 'id') THEN
      ALTER TABLE wallet DROP COLUMN id, ADD COLUMN "userId" text DEFAULT 'me' PRIMARY KEY;
      ALTER TABLE wallet ALTER COLUMN "userId" DROP DEFAULT;
    END IF;
  END $$`,
  ...['wallet_log', 'gacha_history'].map((name) =>
    sql.raw(`DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = '${name}' AND column_name = 'userId') THEN
      ALTER TABLE ${name} DROP CONSTRAINT ${name}_pkey, ADD COLUMN "userId" text NOT NULL DEFAULT 'me', ADD PRIMARY KEY ("userId", position);
      ALTER TABLE ${name} ALTER COLUMN "userId" DROP DEFAULT;
    END IF;
  END $$`),
  ),
  sql`CREATE TABLE IF NOT EXISTS support_requests (token text PRIMARY KEY, "habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, position integer NOT NULL, note text NOT NULL, "createdDate" text NOT NULL, status text, "capsuleId" text)`,
  sql`CREATE TABLE IF NOT EXISTS app_state (key text PRIMARY KEY, value jsonb NOT NULL)`,
];
