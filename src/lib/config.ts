import fs from "fs";
import os from "os";
import path from "path";

// this is where the CLI saves your JWT and projectId
// on Mac/Linux: /Users/yourname/.autodeploy/config.json
// on Windows:   C:\Users\yourname\.autodeploy\config.json
const CONFIG_DIR = path.join(os.homedir(), ".autodeploy");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

// shape of the config file

export interface SavedProject {
  projectId: string;
  deploySecret: string;
  name: string;
  repo: string;
  isPrivate: boolean;
}

interface Config {
  token?: string; // the JWT your backend issued after login
  projectId?: string; // saved after running "autodeploy init"
  username?: string; // github username, saved for display purposes
  githubToken?: string; // GitHub access token for Octokit
  projects?: SavedProject[]; // all projects this user has init'd
  activeProject?: string; // projectId of currently active project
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

export function saveProjects(projects: SavedProject[]) {
  const existing = getConfig();
  saveConfig({ ...existing, projects, activeProject: projects[0]?.projectId });
}

export function saveProject(project: SavedProject) {
  const existing = getConfig();
  const projects = existing.projects ?? [];
  const existingIndex = projects.findIndex(
    (p) => p.projectId === project.projectId,
  );
  if (existingIndex >= 0) {
    projects[existingIndex] = project;
  } else {
    projects.push(project);
  }
  saveConfig({ ...existing, projects, activeProject: project.projectId });
}

// returns the currently active project or undefined
export function getActiveProject(): SavedProject | undefined {
  const config = getConfig();
  if (!config.activeProject || !config.projects) return undefined;
  return config.projects.find((p) => p.projectId === config.activeProject);
}

export function setActiveProject(projectId: string): boolean {
  const config = getConfig();
  const exists = config.projects?.some((p) => p.projectId === projectId);
  if (!exists) return false;
  saveConfig({ ...config, activeProject: projectId });
  return true;
}

// returns all saved projects
export function getAllProjects(): SavedProject[] {
  return getConfig().projects ?? [];
}

// deletes the entire config (called if user wants to log out)
export function clearConfig() {
  try {
    fs.unlinkSync(CONFIG_FILE);
  } catch {
    // file didn't exist, that's fine
  }
}
