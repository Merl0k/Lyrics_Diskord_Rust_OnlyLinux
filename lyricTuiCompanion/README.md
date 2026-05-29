# LyricTuiCompanion Status-Only

This Vencord userplugin has no floating overlay. It only updates Discord Custom Status with the current lyric returned by the Rust binary:

```bash
lyric_tui --json-once
```

Recommended settings:

- `binaryPath`: `/home/merlok/lyric_tui_v2/target/release/lyric_tui`
- `updateDiscordStatus`: `true`
- `updateMs`: `500`
- `statusMinIntervalSec`: `2`
- `statusTemplate`: `{lyric}` or `{lyric} — {artist}`
- `mergeShortLines`: `true`

For faster updates, try:

- `updateMs`: `300`
- `statusMinIntervalSec`: `1`

Do not set very aggressive intervals for long periods. Discord may cache or rate-limit frequent custom status changes.
