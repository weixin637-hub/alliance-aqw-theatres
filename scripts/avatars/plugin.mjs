// Adds the character files to the built site, unlocking the ones that may not be shared.
import fs from 'node:fs';
import { readKey, shortHash, unlock } from './lock.mjs';

const NAME = 'virtual:avatars';
export function avatars() {
  const files = {};
  return {
    name: 'avatars',
    buildStart() {
      const key = readKey();
      if (!key && (process.env.CI || process.env.WORKERS_CI)) throw new Error('AVATAR_KEY is missing, so the locked characters can’t be opened. In Cloudflare, add it under Settings > Build > Variables and secrets, as a Secret. See docs/SETUP.md.');
      if (!key) this.warn('No AVATAR_KEY in .env.local: building with the shareable characters only.');
      const add = (file, data) => {
        const name = file.replace(/\.\w+$/, '');
        files[name] = `/assets/${name}-${shortHash(data)}.pack`;
        this.emitFile({ type: 'asset', fileName: files[name].slice(1), source: data });
      };
      for (const f of fs.readdirSync('avatars/open')) add(f, fs.readFileSync(`avatars/open/${f}`));
      if (key) for (const f of fs.readdirSync('avatars/locked')) add(f, unlock(fs.readFileSync(`avatars/locked/${f}`), key));
    },
    resolveId: (id) => (id === NAME ? `\0${NAME}` : undefined),
    load: (id) => (id === `\0${NAME}` ? `export default ${JSON.stringify(files)}` : undefined),
  };
}
