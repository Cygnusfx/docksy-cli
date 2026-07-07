import fs from "fs";
import os from "os";
import path from "path";

// this is where the CLI saves your JWT and projectId
// on Mac/Linux: /Users/yourname/.autodeploy/config.json
// on Windows:   C:\Users\yourname\.autodeploy\config.json
const CONFIG_DIR = path.join(os.homedir(), ".autodeploy");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

// shape of the config file
interface Config {
  token?: string; // the JWT your backend issued after login
  projectId?: string; // saved after running "autodeploy init"
  username?: string; // github username, saved for display purposes
  githubToken?: string; // GitHub access token for Octokit
}

// reads the config file and returns it as an object
// if file doesn't exist yet (first time), returns empty object
export function getConfig(): Config {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// saves the entire config object to disk
// { mode: 0o600 } means only the current OS user can read this file
// nobody else on the same machine can cat it
function saveConfig(config: Config) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
}

// saves just the token (called after login)
export function saveToken(
  token: string,
  githubToken: string,
  username: string,
) {
  const existing = getConfig();
  saveConfig({ ...existing, token, githubToken, username });
}

// saves just the projectId (called after init)
export function saveProjectId(projectId: string) {
  const existing = getConfig();
  saveConfig({ ...existing, projectId });
}

// deletes the entire config (called if user wants to log out)
export function clearConfig() {
  try {
    fs.unlinkSync(CONFIG_FILE);
  } catch {
    // file didn't exist, that's fine
  }
}
