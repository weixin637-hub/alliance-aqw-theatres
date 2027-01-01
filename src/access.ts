import type { Role } from '../shared/protocol.ts';

/**
 * Who may walk into which room. The server checks the snack bar and the terrace
 * again on every step; this file only decides which doors open on screen.
 */
export type Room = 'snackBar' | 'gasStation' | 'terrace';

const MAY_ENTER: Record<Room, Role[]> = {
  snackBar: ['staff', 'admin', 'owner'],
  gasStation: ['member', 'staff', 'admin', 'owner'],
  terrace: ['staff', 'admin', 'owner'],
};
export const REFUSED: Record<Room, string> = {
  snackBar: 'Staff only. Order from the counter at the front.',
  gasStation: 'The gas station is closed.',
  terrace: 'The crew terrace is for staff and admins.'
};
let role: Role = 'member';
export const setRole = (r: Role) => void (role = r);
export const mayEnter = (room: Room) => MAY_ENTER[room].includes(role);
