import { domain } from './domain';
import { transact } from './database';
export { periodKey } from './domain';
type Domain = ReturnType<typeof domain>;
function command<Args extends unknown[], Result>(
  select: (operations: Domain) => (...args: Args) => Result,
) {
  return (...args: Args) =>
    transact((data, backupKey) => select(domain(data, backupKey))(...args));
}
const store = {
  notifications: command((store) => store.notifications),
  markNotificationsRead: command((store) => store.markNotificationsRead),
  users: command((store) => store.users),
  userProfile: command((store) => store.userProfile),
  signIn: command((store) => store.signIn),
  signOut: command((store) => store.signOut),
  sessionUser: command((store) => store.sessionUser),
  me: command((store) => store.me),
  discover: command((store) => store.discover),
  season: command((store) => store.season),
  joinSeason: command((store) => store.joinSeason),
  cheer: command((store) => store.cheer),
  follow: command((store) => store.follow),
  unfollow: command((store) => store.unfollow),
  feed: command((store) => store.feed),
  setHabitVisibility: command((store) => store.setHabitVisibility),
  state: command((store) => store.state),
  exportData: command((store) => store.exportData),
  importData: command((store) => store.importData),
  habits: command((store) => store.habits),
  graduate: command((store) => store.graduate),
  setHabitArchived: command((store) => store.setHabitArchived),
  moveHabit: command((store) => store.moveHabit),
  capsules: command((store) => store.capsules),
  report: command((store) => store.report),
  compare: command((store) => store.compare),
  createSupportRequest: command((store) => store.createSupportRequest),
  supportRequests: command((store) => store.supportRequests),
  respondSupportRequest: command((store) => store.respondSupportRequest),
  wallet: command((store) => store.wallet),
  giftFreeze: command((store) => store.giftFreeze),
  spin: command((store) => store.spin),
  gachaHistory: command((store) => store.gachaHistory),
  createHabit: command((store) => store.createHabit),
  inheritHabit: command((store) => store.inheritHabit),
  checkin: command((store) => store.checkin),
  applyFreeze: command((store) => store.applyFreeze),
  revive: command((store) => store.revive),
  advanceCheckin: command((store) => store.advanceCheckin),
  useHint: command((store) => store.useHint),
  createCapsule: command((store) => store.createCapsule),
  createGroupCapsule: command((store) => store.createGroupCapsule),
  joinGroupCapsule: command((store) => store.joinGroupCapsule),
  openCapsule: command((store) => store.openCapsule),
  advance: command((store) => store.advance),
  reset: command((store) => store.reset),
};
export default store;
