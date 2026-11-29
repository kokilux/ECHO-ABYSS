# Archived scripts

These produced the original one-off promo (`promo/echo-abyss-short.mp4`) and are
kept only so that file can be reproduced. They are **not** part of the current
capture pipeline.

They differ from `scripts/demo/` in ways that make them unsuitable for routine use:

- They assume a throwaway `/tmp/echo-promo` workspace and, for
  `make-promo-audio.py`, Python with its own audio dependencies.
- `assemble-promo.mjs` expects an ffmpeg binary at `/tmp/ffmpeg-pkg/package/ffmpeg`
  (override with `FFMPEG_PATH`).
- They have no versioning, manifest or `demos/index.json` integration.

For per-merge gameplay footage, use `scripts/demo/version.mjs` as documented in
[`../../demos/README.md`](../../demos/README.md).
