/*
 * Vencord userplugin: Discord Custom Status lyrics companion.
 * This version has NO floating overlay. It only updates your Discord custom status
 * using the Rust lyric_tui binary in --json-once mode.
 */

import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { Toasts } from "@webpack/common";

const Native = VencordNative.pluginHelpers.LyricTuiCompanion as PluginNative<typeof import("./native")>;

const CustomStatus = getUserSettingLazy<{
    text: string;
    emojiId: string;
    emojiName: string;
    createdAtMs: string;
    expiresAtMs: string;
}>("status", "customStatus")!;

const settings = definePluginSettings({
    binaryPath: {
        type: OptionType.STRING,
        description: "Path to the compiled lyric_tui binary. Empty means 'lyric_tui' from PATH.",
        default: "lyric_tui",
        placeholder: "/home/merlok/lyric_tui_v2/target/release/lyric_tui"
    },
    updateMs: {
        type: OptionType.NUMBER,
        description: "How often to ask the Rust app for the current lyric, in milliseconds. Lower = faster, but heavier.",
        default: 500,
        minimum: 250,
        maximum: 5000
    },
    updateDiscordStatus: {
        type: OptionType.BOOLEAN,
        description: "Write the current lyric into your Discord Custom Status.",
        default: true
    },
    onlyWhenPlaying: {
        type: OptionType.BOOLEAN,
        description: "Update Custom Status only while the player status is Playing.",
        default: true
    },
    statusTemplate: {
        type: OptionType.STRING,
        description: "Custom Status format. Available: {lyric}, {previous}, {next}, {artist}, {title}, {time}.",
        default: "{lyric}",
        placeholder: "{lyric} — {artist}"
    },
    statusEmoji: {
        type: OptionType.STRING,
        description: "Emoji shown before the Custom Status. Use a normal emoji, for example 🎵. Empty = no emoji.",
        default: "🎵"
    },
    statusMinIntervalSec: {
        type: OptionType.NUMBER,
        description: "Minimum delay between Custom Status changes. 1-2 is fast, 5-10 is safer.",
        default: 2,
        minimum: 1,
        maximum: 300
    },
    mergeShortLines: {
        type: OptionType.BOOLEAN,
        description: "If the current lyric line is very short, append the next line so the status does not feel empty.",
        default: true
    },
    shortLineMaxChars: {
        type: OptionType.NUMBER,
        description: "A lyric is considered short if it has this many characters or fewer.",
        default: 18,
        minimum: 1,
        maximum: 80
    },
    showDebugToasts: {
        type: OptionType.BOOLEAN,
        description: "Show a toast when the plugin starts/stops or fails to update status.",
        default: false
    }
});

let timer: number | undefined;
let lastDiscordStatus = "";
let lastDiscordStatusAt = 0;
let lastErrorToastAt = 0;

function compact(value: unknown): string {
    return String(value ?? "").replace(/\s+/g, " ").trim();
}

function limitStatus(value: string): string {
    return compact(value).slice(0, 128);
}

function maybeToast(message: string, type = Toasts.Type.MESSAGE) {
    if (!settings.store.showDebugToasts) return;

    Toasts.show({
        message,
        type,
        id: Toasts.genId()
    });
}

function buildDiscordStatus(snapshot: any): string {
    const track = snapshot?.track ?? {};
    const lyrics = snapshot?.lyrics ?? {};

    const previous = compact(lyrics.previous);
    let lyric = compact(lyrics.current);
    const next = compact(lyrics.next);

    if (!lyric) {
        lyric = compact(`${track.artist ?? ""} — ${track.title ?? ""}`) || "Listening";
    }

    if (
        settings.store.mergeShortLines
        && lyric.length > 0
        && lyric.length <= Number(settings.store.shortLineMaxChars || 18)
        && next
    ) {
        lyric = `${lyric} / ${next}`;
    }

    const artist = compact(track.artist);
    const title = compact(track.title);
    const time = compact(`${track.position_formatted ?? ""} / ${track.length_formatted ?? ""}`);

    return limitStatus(
        String(settings.store.statusTemplate || "{lyric}")
            .replaceAll("{lyric}", lyric)
            .replaceAll("{previous}", previous)
            .replaceAll("{next}", next)
            .replaceAll("{artist}", artist)
            .replaceAll("{title}", title)
            .replaceAll("{time}", time)
    );
}

async function updateDiscordCustomStatus(snapshot: any) {
    if (!settings.store.updateDiscordStatus) return;
    if (!snapshot?.ok) return;
    if (!CustomStatus) return;

    const track = snapshot.track ?? {};
    if (settings.store.onlyWhenPlaying && track.status !== "Playing") return;

    const text = buildDiscordStatus(snapshot);
    if (!text) return;

    const minIntervalMs = Math.max(1, Number(settings.store.statusMinIntervalSec || 2)) * 1000;
    const now = Date.now();

    if (text === lastDiscordStatus) return;
    if (now - lastDiscordStatusAt < minIntervalMs) return;

    lastDiscordStatus = text;
    lastDiscordStatusAt = now;

    try {
        const emojiName = compact(settings.store.statusEmoji);

        await CustomStatus.updateSetting({
            text,
            emojiName,
            emojiId: emojiName ? "0" : "",
            createdAtMs: Date.now().toString(),
            expiresAtMs: "0"
        });
    } catch (error) {
        const now = Date.now();
        if (now - lastErrorToastAt > 10_000) {
            lastErrorToastAt = now;
            Toasts.show({
                message: `Lyric status update failed: ${String(error)}`,
                type: Toasts.Type.FAILURE,
                id: Toasts.genId()
            });
        }
    }
}

async function poll() {
    try {
        const snapshot = await Native.getSnapshot(settings.store.binaryPath);
        void updateDiscordCustomStatus(snapshot);
    } catch (error) {
        const now = Date.now();
        if (now - lastErrorToastAt > 10_000) {
            lastErrorToastAt = now;
            Toasts.show({
                message: `Lyric TUI bridge error: ${String(error)}`,
                type: Toasts.Type.FAILURE,
                id: Toasts.genId()
            });
        }
    }
}

export default definePlugin({
    name: "LyricTuiCompanion",
    description: "Updates your Discord Custom Status with the current synced lyric from the Rust Lyric TUI binary. No overlay.",
    authors: [{ name: "Loki GOD", id: 0n }],
    settings,

    start() {
        maybeToast("Lyric status companion started");
        void poll();
        timer = window.setInterval(poll, Math.max(250, Number(settings.store.updateMs || 500)));
    },

    stop() {
        if (timer) window.clearInterval(timer);
        timer = undefined;
        lastDiscordStatus = "";
        lastDiscordStatusAt = 0;
        maybeToast("Lyric status companion stopped");
    }
});
