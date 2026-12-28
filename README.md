# 05_Pokeroles

Pokémon GO keeper reference: pick a Pokémon, check raid usefulness, PvP rankings in Great / Ultra / Master League (current and best historical rank), Mega Evolutions (in game and announced) and Dynamax / Gigantamax availability. Links to other forms and evolutions, light and dark mode, Party Power toggle. No accounts, English UI.

## Data sources

- **PokeMiners Game Master via [mgrann03/pokemon-resources](https://github.com/mgrann03/pokemon-resources)** (`pogo_pkm.json`, `pogo_fm.json`, `pogo_cm.json`): stats, types, moves, release state, shadows.
- **Announced Mega Evolutions** (`pogo_pkm_manual_announced.json` from the same repository, used by DialgaDex): future Megas marked `Announced, not in game`.
- **[PvPoke](https://github.com/pvpoke/pvpoke)** (MIT): current `rankings-{1500,2500,10000}.json` for Great / Ultra / Master plus monthly git-history snapshots since 2020 for the best historical rank.
- **[Pokémon GO Hub database](https://db.pokemongohub.net)**: Dynamax and Gigantamax availability lists and Max Battle attacker / tank rankings. Respects robots.txt.

Raid rankings are calculated locally from Game Master stats and moves with a DialgaDex/GamePress-style comprehensive DPS model at level 40, neutral target. Two rankings are generated: solo and Party Power with 2 players; the UI defaults to Party Power on and has a toggle. The ranking pool includes base forms, shadows and released or announced Megas. The UI shows letter grades and short verdicts instead of raw stats.

## Commands

```sh
npm install
npm run data:build   # fetch sources, update public/data/pokedex.json
npm run dev          # http://127.0.0.1:5180
npm run build
npm test
npm run lint
```

`data:build` caches PvPoke monthly snapshots in `.cache/` (gitignored), so repeat runs only download new months. Source data is fetched fresh on every run.

## Notes

- Mapping between PvPoke species, DialgaDex forms and Hub slugs is explicit in `scripts/build-data.mjs`; missing combat forms fail loudly in the build log.
- Historical PvP ranks come from one commit per month, so the shown date is the snapshot month.
- Max Battle availability comes from the Hub category lists; Duraludon is included even though DialgaDex still marks it unreleased.
- App is a static Vite + React + TypeScript site; `public/data/pokedex.json` is embedded at build time.
