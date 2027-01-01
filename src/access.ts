/**
 * Who may walk into which room. Milestone 1 replaces `currentRole` with the role
 * the server confirms at sign-in, and the server then checks every doorway move
 * as well: this file only decides what the browser shows.
 */
export type Role = 'member' | 'staff' | 'admin' | 'owner';
export type Room = 'snackBar' | 'gasStation';

const MAY_ENTER: Record<Room, Role[]> = {
  snackBar: ['staff', 'admin', 'owner'],
  gasStation: ['member', 'staff', 'admin', 'owner'],
};
export const REFUSED: Record<Room, string> = {
  snackBar: 'Staff only. Order from the counter at the front.',
  gasStation: 'The gas station is closed.',
};

const ROLES: Role[] = ['member', 'staff', 'admin', 'owner'];
/** The look test has no sign-in, so everyone is the owner unless the address says `?as=member`. */
function currentRole(): Role {
  const asked = new URLSearchParams(location.search).get('as') as Role | null;
  return asked && ROLES.includes(asked) ? asked : 'owner';
}
export const role = currentRole();
export const mayEnter = (room: Room) => MAY_ENTER[room].includes(role);
