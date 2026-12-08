import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from 'drizzle-orm/pg-core';
import type { Capsule, Database, Frequency, Prize, Ticket } from './types';

const position = () => integer().notNull();
export const habits = pgTable('habits', {
  id: text().primaryKey(),
  position: position(),
  name: text().notNull(),
  frequency: text().$type<Frequency>().notNull(),
  createdDate: text().notNull(),
  archived: boolean(),
  freezeGrantStreaks: jsonb().$type<unknown[]>().notNull(),
});
const habitId = () =>
  text()
    .notNull()
    .references(() => habits.id);
export const checkins = pgTable(
  'checkins',
  {
    habitId: habitId(),
    periodKey: text().notNull(),
    checked: boolean().notNull(),
    viaFreeze: boolean().notNull(),
    viaAdvance: boolean().notNull(),
  },
  (table) => [primaryKey({ columns: [table.habitId, table.periodKey] })],
);
export const capsules = pgTable('capsules', {
  id: text().primaryKey(),
  habitId: habitId(),
  position: position(),
  kind: text().$type<Capsule['kind']>().notNull(),
  title: text().notNull(),
  body: text().notNull(),
  createdDate: text().notNull(),
  openDate: text(),
  openedDate: text(),
  milestoneTarget: bigint({ mode: 'number' }),
  authorType: text().$type<NonNullable<Capsule['authorType']>>(),
  authorName: text().notNull(),
  hintRevealed: boolean(),
  targetDate: text(),
  onTrack: boolean(),
});
const balance = () => bigint({ mode: 'number' }).notNull();
export const wallet = pgTable('wallet', {
  id: integer().primaryKey(),
  spins: balance(),
  freeze: balance(),
  advance: balance(),
  hint: balance(),
});
export const walletLog = pgTable('wallet_log', {
  position: integer().primaryKey(),
  date: text().notNull(),
  ticket: text().$type<Ticket>().notNull(),
  action: text().$type<'gain' | 'use'>(),
  label: text().notNull(),
});
export const gachaHistory = pgTable('gacha_history', {
  position: integer().primaryKey(),
  date: text().notNull(),
  prize: text().$type<Prize>().notNull(),
});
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
  sql`CREATE TABLE IF NOT EXISTS habits (id text PRIMARY KEY, position integer NOT NULL, name text NOT NULL, frequency text NOT NULL, "createdDate" text NOT NULL, archived boolean, "freezeGrantStreaks" jsonb NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS checkins ("habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, "periodKey" text NOT NULL, checked boolean NOT NULL, "viaFreeze" boolean NOT NULL, "viaAdvance" boolean NOT NULL, PRIMARY KEY ("habitId", "periodKey"))`,
  sql`CREATE TABLE IF NOT EXISTS capsules (id text PRIMARY KEY, "habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, position integer NOT NULL, kind text NOT NULL, title text NOT NULL, body text NOT NULL, "createdDate" text NOT NULL, "openDate" text, "openedDate" text, "milestoneTarget" bigint, "authorType" text, "authorName" text NOT NULL, "hintRevealed" boolean, "targetDate" text, "onTrack" boolean)`,
  sql`CREATE TABLE IF NOT EXISTS wallet (id integer PRIMARY KEY CHECK (id = 1), spins bigint NOT NULL, "freeze" bigint NOT NULL, advance bigint NOT NULL, hint bigint NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS wallet_log (position integer PRIMARY KEY, date text NOT NULL, ticket text NOT NULL, action text, label text NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS gacha_history (position integer PRIMARY KEY, date text NOT NULL, prize text NOT NULL)`,
  sql`CREATE TABLE IF NOT EXISTS support_requests (token text PRIMARY KEY, "habitId" text NOT NULL REFERENCES habits DEFERRABLE INITIALLY DEFERRED, position integer NOT NULL, note text NOT NULL, "createdDate" text NOT NULL, status text, "capsuleId" text)`,
  sql`CREATE TABLE IF NOT EXISTS app_state (key text PRIMARY KEY, value jsonb NOT NULL)`,
];
