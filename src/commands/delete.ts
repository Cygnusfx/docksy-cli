import chalk from "chalk";
import ora from "ora";
import { confirm, input } from "@inquirer/prompts";
import { apiFetch } from "../lib/api";
import {
  getConfig,
  getActiveProject,
  getAllProjects,
  saveProject,
} from "../lib/config";
import { error, success } from "../utils/display";
import fs from "fs";
import os from "os";
import path from "path";

export async function deleteCommand() {
  const config = getConfig();
  const project = getActiveProject();

  if (!config.token) {
    error("Not logged in. Run: autodeploy login");
    process.exit(1);
  }

  if (!project) {
    error("No active project. Run: autodeploy projects to switch");
    process.exit(1);
  }

  console.log();
  console.log(
    chalk.red(`  You are about to delete: ${chalk.bold(project.name)}`),
  );
  console.log(chalk.gray("  This will:"));
  console.log(chalk.gray("  → Stop the running container on your VM"));
  console.log(chalk.gray("  → Delete all deployment history"));
  console.log(chalk.gray("  → Remove the project from autodeploy"));
  console.log(chalk.gray("  → Does NOT delete your GitHub repo or code"));
  console.log();

  const confirmed = await input({
    message: `Type "${project.name}" to confirm deletion:`,
    validate: (val: string) =>
      val === project.name || `Type exactly: ${project.name}`,
  });

  if (confirmed !== project.name) {
    console.log(chalk.gray("Cancelled"));
    return;
  }

  const spinner = ora("Stopping container and deleting project...").start();

  try {
    await apiFetch(`/projects/${project.projectId}`, { method: "DELETE" });
    spinner.succeed("Project deleted");

    // remove from local config
    removeProjectFromConfig(project.projectId);

    console.log();
    success(`"${project.name}" has been deleted`);
    console.log(
      chalk.gray(
        "  Your VM is still running — only the container was stopped\n",
      ),
    );
  } catch (err) {
    spinner.fail("Deletion failed");
    error((err as Error).message);
    process.exit(1);
  }
}

function removeProjectFromConfig(projectId: string) {
  const CONFIG_FILE = path.join(os.homedir(), ".autodeploy", "config.json");
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    const config = JSON.parse(raw);

    // remove this project from the list
    config.projects = (config.projects ?? []).filter(
      (p: { projectId: string }) => p.projectId !== projectId,
    );

    // if this was the active project, switch to first remaining or clear
    if (config.activeProject === projectId) {
      config.activeProject = config.projects[0]?.projectId ?? undefined;
    }

    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), {
      mode: 0o600,
    });
  } catch {}
}
