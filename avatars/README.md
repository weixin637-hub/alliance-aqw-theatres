# Characters

All characters are by [Quaternius](https://quaternius.com), prepared for the site by the scripts in `scripts/avatars`.

| Folder | Characters | Packs | License |
| --- | --- | --- | --- |
| `open` | Humans, their outfits and movements | Universal Base Characters, Modular Character Outfits - Fantasy, Universal Animation Library | [CC0](https://creativecommons.org/publicdomain/zero/1.0/): free for anyone to use and share |
| `open` | Sunny's hat, bandana, star and belt; the ice cream man's spectacles, paper hat, moustache, bow tie and apron; the cooks' hats, aprons and tools | Our own, made in `scripts/avatars/extras.mjs` | Same as this project |
| `open` | Four mechs | Animated Mech Pack | CC0 |
| `locked` | Elves and orcs | Characters - Fantasy Races | [Quaternius Asset License](https://quaternius.com/license.html) |
| `locked` | Seven monsters | Bestiary - Dungeon Monsters Kit (Source, bought by the owner) | Quaternius Asset License |

The Quaternius Asset License lets this website use those models but not hand out the model files. So they are locked (AES-256-GCM) before they enter this public repository. The build unlocks them with `AVATAR_KEY`, which lives only in Cloudflare's build secrets and the owner's `.env.local`. Without the key, the site builds with the humans and mechs only.

**Never add original packs or unlocked models to this repository.** They belong outside it, or in `models/`, which Git ignores.

## Changing the characters

1. Unpack the packs into a folder outside this project.
2. `python scripts/avatars/extract.py <that folder>` takes out the needed shapes, movements and pictures. It needs Python with numpy and Pillow.
3. `node scripts/avatars/pack.mjs` works out the movements (folds the mechs into a sitting pose, which their pack lacks, and adds the waves of Sunny and the ice cream man and the work of the four cooks), makes the lighter versions, and writes the files here, locking those that need it.
