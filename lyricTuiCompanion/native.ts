/*
 * Experimental Vencord userplugin native bridge for Lyric TUI.
 * This file runs in Node/Electron, so it may use child_process.
 */

import { IpcMainInvokeEvent } from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function getSnapshot(_: IpcMainInvokeEvent, binaryPath: string): Promise<any> {
    const command = binaryPath?.trim() || "lyric_tui";

    const { stdout } = await execFileAsync(command, ["--json-once"], {
        timeout: 3000,
        maxBuffer: 1024 * 1024
    });

    return JSON.parse(stdout);
}
