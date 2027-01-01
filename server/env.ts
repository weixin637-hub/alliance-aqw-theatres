import type { LiveRoom } from './room.ts';
import type { MovieRelay } from './relay.ts';

export interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  ROOM?: DurableObjectNamespace<LiveRoom>;
  MOVIE?: DurableObjectNamespace<MovieRelay>;
  SIGNIN_LIMIT?: RateLimit;
  JOIN_LIMIT?: RateLimit;
  /** Secrets, set in the Cloudflare dashboard and never in code. */
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  OWNER_ID?: string;
  /** Turns GIFs on. KLIPY has browsers search directly, so signed-in members' browsers receive this key. */
  KLIPY_KEY?: string;
  /** For tests on this computer only; any address that isn't local is ignored. */
  DISCORD_TEST_URL?: string;
}
export type ReadyEnv = Env & Required<Pick<Env, 'DB' | 'ROOM' | 'MOVIE' | 'DISCORD_CLIENT_ID' | 'DISCORD_CLIENT_SECRET' | 'OWNER_ID'>>;

export const isReady = (env: Env): env is ReadyEnv => !!(env.DB && env.ROOM && env.MOVIE && env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET && env.OWNER_ID);

/** There is one room and one relay, both asked to live in Asia-Pacific, where most members are. */
export const theRoom = (env: ReadyEnv) => env.ROOM.get(env.ROOM.idFromName('main'), { locationHint: 'apac' });
export const theMovie = (env: ReadyEnv) => env.MOVIE.get(env.MOVIE.idFromName('main'), { locationHint: 'apac' });

/** Security events only: never tokens, cookies or whole messages. */
export function securityLog(event: string, detail: Record<string, string | number | undefined>) {
  console.log(JSON.stringify({ security: event, ...detail }));
}
