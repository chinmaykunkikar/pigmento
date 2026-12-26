import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

const FOLDER_WINDOW = `
ObjC.import("AppKit");
const app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
const panel = $.NSOpenPanel.openPanel;
panel.canChooseDirectories = true;
panel.canChooseFiles = false;
panel.prompt = "Add project";
panel.message = "Choose a project folder";
panel.level = $.NSModalPanelWindowLevel;
app.activateIgnoringOtherApps(true);
panel.runModal == $.NSModalResponseOK ? panel.URL.path.js : "";
`;

export const canChooseFolder = (): boolean =>
  process.platform === "darwin" && !process.env.SSH_CONNECTION;

export async function chooseFolder(signal: AbortSignal): Promise<string | null> {
  const { stdout } = await run("osascript", ["-l", "JavaScript", "-e", FOLDER_WINDOW], { signal });
  return stdout.replace(/\n$/, "") || null;
}
