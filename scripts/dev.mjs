// Runs the whole site on this computer, with a pretend Discord to sign in with.
import { spawn } from 'node:child_process';
import { server } from './pretend-discord.mjs';
server.listen(8899, '127.0.0.1');
const site = spawn('npx wrangler dev --port 8787 --ip 127.0.0.1 --env-file tests/local.env', { shell: true, stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
site.on('exit', (code) => process.exit(code ?? 0));
