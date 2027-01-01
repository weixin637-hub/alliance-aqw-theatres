// Runs the whole site on this computer, with a pretend Discord to sign in with.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { server } from './pretend-discord.mjs';
server.listen(8899, '127.0.0.1');
// Your own test keys, such as KLIPY_KEY for GIFs. Git ignores this file.
const own = fs.existsSync('.env.local') ? ' --env-file .env.local' : '';
const site = spawn(`npx wrangler dev --port 8787 --ip 127.0.0.1 --env-file tests/local.env${own}`, { shell: true, stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
site.on('exit', (code) => process.exit(code ?? 0));
