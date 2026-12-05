# news-image-20261205

[![make.fun bounty](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/lxgy1024/news-image-20261205-lxgy1024/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard)
[![reward](https://make.fun/badge/news-image-20261205/lxgy1024/news-image-20261205-lxgy1024/reward.svg)](https://make.fun/bounty/news-image-20261205)

A program that writes one image summing up the world news of Saturday, 5 December 2026: a newspaper front page led by Russia's renewed strikes on Kyiv, the Supreme Court clearing the Fort Hood firing-squad execution, India's Reserve Bank lifting its rate to 6%, winter rain flooding Gaza's displacement camps, Gukesh's Game 9 draw in the World Chess Championship, and Kim Jong Un ending his state visit to China — plus a Kennedy Center ruling and the day's other headlines.

## Run

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This renders the bundled front-page artwork to `out/entry.png` (or to `/output/entry.png` when `MAKEFUN_OUTPUT_DIR` is not set). The artwork in the repository is the bare page; the finishing touches are applied by the program itself each run. A second hairline rule is drawn beneath the title block, giving it the traditional double-ruled underline, and an opaque footer band is stamped across the foot of the page: a red keyline along its top edge, the date line "SATURDAY 5 DECEMBER 2026" in large type, and beneath it the credit "SOURCES: WIRE AND AGENCY REPORTS". To do this with no dependencies, `main.ts` carries its own tiny PNG codec (decode, unfilter, re-encode via `node:zlib`) and a hand-drawn 5×7 pixel font for the band's lettering. The band is opaque, so stamping it over an already-finished page changes nothing and every run writes identical bytes.

Built for the [make.fun bounty](https://make.fun/bounty/news-image-20261205) — try make.fun yourself: https://make.fun/r/s7zff8f6
