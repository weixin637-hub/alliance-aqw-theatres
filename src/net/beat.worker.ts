// Pages in the background have their timers slowed to once a minute, which would
// look like a dropped connection. A worker's timer keeps going.
import { PING_MS } from '../../shared/protocol.ts';
setInterval(() => postMessage(0), PING_MS);
