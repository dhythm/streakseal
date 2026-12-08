export type Frequency = 'daily' | 'weekly' | 'monthly' | 'weekdays';
export type Visibility = 'public' | 'private';
export type Category = '運動' | '学習' | '生活' | '仕事' | '創作' | 'その他';
export const categories: Category[] = [
  '運動',
  '学習',
  '生活',
  '仕事',
  '創作',
  'その他',
];
export interface User {
  id: string;
  name: string;
  bio: string;
}
export type AuthProvider = 'line' | 'google';
export interface Account {
  id: string;
  userId: string;
  providerId: AuthProvider;
  accountId: string;
  createdAt: string;
}
export interface Session {
  token: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}
export interface Cheer {
  habitId: string;
  fromUserId: string;
  date: string;
  comment?: string;
}
interface LatestCheerComment {
  fromUserName: string;
  comment: string;
  date: string;
}
export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'cheer'
    | 'follow'
    | 'openable'
    | 'milestone'
    | 'promise'
    | 'inherit'
    | 'gift';
  text: string;
  date: string;
  read: boolean;
  habitId?: string;
}
export interface NotificationData {
  items: AppNotification[];
  unread: number;
}
export interface Follow {
  followerId: string;
  followeeId: string;
}
export interface Title {
  id: string;
  name: string;
  description: string;
  earned: boolean;
}
export interface UserSummary extends User {
  titleName?: string;
  isCurrent: boolean;
  publicHabits: number;
  followers: number;
  following: number;
  followedByMe: boolean;
}
export interface DiscoverItem {
  lineage?: HabitLineage;
  graduation?: GraduationRecord & { title: string; body: string; date: string };
  habitId: string;
  name: string;
  frequency: Frequency;
  weekdays?: number[];
  isDueToday: boolean;
  category: Category;
  owner: Pick<UserSummary, 'id' | 'name' | 'titleName'>;
  status: 'active' | 'broken';
  currentStreak: number;
  maxStreak: number;
  checkedCurrentPeriod: boolean;
  cheerCount: number;
  latestCheerComment?: LatestCheerComment;
  cheeredByMe: boolean;
  followedByMe: boolean;
}
export interface UserProfile {
  user: User;
  titles: Title[];
  isCurrent: boolean;
  followers: number;
  following: number;
  followedByMe: boolean;
  habits: DiscoverItem[];
  stats: {
    totalCheckedPeriods: number;
    openedMilestones: number;
    openedCapsules: number;
  };
}
export interface FeedItem {
  date: string;
  userId: string;
  userName: string;
  type: 'started' | 'opened' | 'cheered';
  habitId: string;
  habitName: string;
  text: string;
  comment?: string;
}
export interface FeedData {
  following: UserSummary[];
  items: FeedItem[];
}
export interface HabitLineage {
  fromUserId: string;
  fromUserName: string;
  fromHabitId: string;
  fromHabitName: string;
  originalMaxStreak: number;
  generation: number;
}
export interface Habit {
  seasonMonth?: string;
  previousSeasonMonths?: string[];
  lineage?: HabitLineage;
  ownerId: string;
  visibility: Visibility;
  category: Category;
  id: string;
  name: string;
  frequency: Frequency;
  weekdays?: number[];
  createdDate: string;
  archived?: boolean;
  graduatedAt?: string;
  freezeGrantStreaks: unknown[];
}
export interface GraduationRecord {
  checkedPeriods: number;
  maxStreak: number;
}
export interface ExtraCondition {
  type: 'cheers' | 'followers';
  target: number;
}
export type ConditionProgress = ExtraCondition & {
  current: number;
  met: boolean;
};
interface GroupFields {
  groupMembers: { userId: string; habitId: string | null }[];
  groupDays: number;
}
interface CapsuleMeta extends Partial<GroupFields> {
  photo?: string;
  extraConditions?: ExtraCondition[];
  graduationRecord?: GraduationRecord;
  replyToId?: string;
  recipientId?: string;
  id: string;
  habitId: string;
  title: string;
  body: string;
  authorName: string;
  authorType?: 'system' | 'self' | 'supporter';
  createdDate: string;
  openedDate: string | null;
  hintRevealed?: boolean;
}
export type Capsule = CapsuleMeta &
  (
    | (GroupFields & {
        kind: 'group';
        openDate: string | null;
      })
    | { kind: 'milestone'; milestoneTarget: number; openDate: null }
    | {
        kind: 'letter' | 'anniversary' | 'graduation';
        openDate: string;
        targetDate?: string;
        onTrack?: boolean;
        repairLockedPeriod?: string;
      }
  );
export type LimitedTicket = 'freeze' | 'advance' | 'hint';
export type Ticket = LimitedTicket | 'spin';
export type Prize = LimitedTicket | 'again';
export type Wallet = Record<LimitedTicket | 'spins', number>;
export interface TicketEntry {
  date: string;
  ticket: Ticket;
  action?: 'gain' | 'use';
  label: string;
}
export interface GachaEntry {
  date: string;
  prize: Prize;
}
export interface SupportRequest {
  token: string;
  habitId: string;
  note: string;
  createdDate: string;
  status?: 'pending' | 'fulfilled';
  capsuleId?: string | null;
}
export type PeriodRecords = Record<string, Set<string>>;
export interface Database {
  accounts: Account[];
  sessions: Session[];
  users: User[];
  currentUserId: string;
  follows: Follow[];
  cheers: Cheer[];
  notifications: AppNotification[];
  dayOffset: number;
  settledDate: string;
  habits: Habit[];
  capsules: Capsule[];
  wallets: Record<string, Wallet>;
  ticketLogs: Record<string, TicketEntry[]>;
  gachaLogs: Record<string, GachaEntry[]>;
  supportRequests: SupportRequest[];
  checkins: PeriodRecords;
  freezes: PeriodRecords;
  repairs: PeriodRecords;
  prechecks: PeriodRecords;
}
type RecordKey = 'checkins' | 'freezes' | 'prechecks' | 'repairs';
export type Backup = Omit<Database, RecordKey | 'sessions'> &
  Record<RecordKey, Record<string, string[]>> & {
    app: 'streakseal';
    version: 3;
    exportedAt: string;
    sealedPromises?: string;
  };
export interface HistoryEntry {
  periodKey: string;
  checked: boolean;
  viaFreeze: boolean;
  viaRepair: boolean;
  viaAdvance: boolean;
}
export interface TimelineEvent {
  capsuleId: string;
  title: string;
  type: 'created' | 'opened';
}
type HabitStatus =
  | { status: 'broken'; brokePeriod: string }
  | { status: 'active'; brokePeriod: null };
export type HabitView = Pick<
  Habit,
  | 'lineage'
  | 'seasonMonth'
  | 'id'
  | 'name'
  | 'frequency'
  | 'weekdays'
  | 'createdDate'
  | 'graduatedAt'
  | 'visibility'
  | 'category'
> &
  HabitStatus & {
    cheerCount: number;
    latestCheerComment?: LatestCheerComment;
    archived: boolean;
    graduated: boolean;
    currentStreak: number;
    maxStreak: number;
    checkedCurrentPeriod: boolean;
    revival: {
      eligible: boolean;
      available: boolean;
      usedCount: number;
      limit: number;
    };
    isDueToday: boolean;
    periodRemainingDays: number;
    nextMilestone: { target: number; remaining: number } | null;
    nextMissedPeriod: string | null;
    frozenPeriods: string[];
    precheckedPeriods: string[];
    nextPeriodPrechecked: boolean;
    timeline: {
      periodKey: string;
      state:
        | 'advance'
        | 'freeze'
        | 'repair'
        | 'current-done'
        | 'current'
        | 'done'
        | 'missed';
      events: TimelineEvent[];
    }[];
  };
export type GroupCapsule = Extract<Capsule, { kind: 'group' }>;
type GroupMeta = Omit<
  GroupCapsule,
  'body' | 'photo' | 'groupMembers' | 'openDate'
> & {
  groupMembers: (GroupCapsule['groupMembers'][number] & {
    name: string;
    habitName: string | null;
    status: 'pending' | 'joined' | 'active' | 'broken';
  })[];
};
type DatedMeta =
  | Omit<Extract<Capsule, { openDate: string }>, 'body' | 'photo'>
  | (GroupMeta & { openDate: string });
type MilestoneMeta = Omit<
  Extract<Capsule, { kind: 'milestone' }>,
  'body' | 'photo'
>;
export type CapsuleState =
  | (GroupMeta & { openDate: null; status: 'forming' })
  | ((DatedMeta | MilestoneMeta) &
      (
        | {
            status: 'opened';
            photo?: string;
            openedDate: string;
            body: string;
            history: HistoryEntry[];
            openedStreak: number;
          }
        | { status: 'openable'; hasPhoto: boolean }
      ))
  | (MilestoneMeta & {
      status: 'sealed';
      hasPhoto: boolean;
      progressPeriods: number;
      conditions: ConditionProgress[];
      remainingPeriods: number;
    })
  | (DatedMeta &
      (
        | {
            status: 'sealed';
            hasPhoto: boolean;
            remainingDays: number;
            conditions: ConditionProgress[];
            remainingPeriods: number;
            bodyLength?: number;
          }
        | {
            status: 'locked';
            hasPhoto: boolean;
            missedCount: number;
            rescuable: boolean;
            firstMissedDate: string;
          }
      ));
interface PromiseParties {
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
}
export type CapsuleView =
  | (CapsuleState & { promise?: PromiseParties; undelivered?: false })
  | (Pick<DatedMeta, 'id' | 'habitId' | 'openDate' | 'kind'> & {
      status: 'locked';
      promise: PromiseParties;
      undelivered: true;
      hasPhoto: boolean;
      title?: never;
      replyToId?: never;
    });
export interface PeriodStats {
  startDate: string;
  endDate: string;
  checkedPeriods: number;
  achievementRate: number | null;
  openedCapsules: number;
  bestStreak: number;
}
export interface Comparison {
  unit: 'week' | 'month';
  current: PeriodStats;
  previous: PeriodStats | null;
}
export interface Report {
  range: 'week' | 'month';
  startDate: string;
  endDate: string;
  totals: {
    checkedPeriods: number;
    freezeUsed: number;
    openedCapsules: number;
    spins: number;
    tickets: Record<Ticket, { gain: number; use: number }>;
    activeHabits: number;
    currentStreak: number;
  };
  openedCapsules: { title: string; habitName: string; openedDate: string }[];
  perHabit: {
    habitId: string;
    name: string;
    frequency: Frequency;
    checkedPeriods: number;
    openedCount: number;
    currentStreak: number;
    maxStreak: number;
    status: HabitStatus['status'] | 'graduated';
  }[];
}
export interface DashboardData {
  state: { today: string; dayOffset: number };
  habits: HabitView[];
  capsules: CapsuleView[];
  wallet: Wallet & {
    recipients: Pick<User, 'id' | 'name'>[];
    log: TicketEntry[];
    limits: Record<LimitedTicket, number>;
    nearLimit: LimitedTicket[];
  };
  requests: (SupportRequest & { habitName: string; mockUrl: string })[];
  history: GachaEntry[];
}
