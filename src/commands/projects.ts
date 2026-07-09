import { select } from "@inquirer/prompts";
import {
  getConfig,
  getAllProjects,
  setActiveProject,
  getActiveProject,
} from "../lib/config";
import { error, info } from "../utils/display";
import chalk from "chalk";
import ora from "ora";

export async function projectsCommand() {
  const config = getConfig();
  const projects = getAllProjects();
  const activeProject = getActiveProject();
  if (!config.token || !config.githubToken) {
    error("Not logged in. Run: autodeploy login");
    process.exit(1);
  }

  if (projects.length === 0) {
    error("  No projects found!");
    info("  Run: autodeploy init to create a new project\n");
    process.exit(0);
  }

  console.log(chalk.bold.blue("\n  autodeploy — Manage your projects\n"));

  if (!activeProject) {
    error(chalk.red("  No active project yet! \n"));
  } else {
    console.log(
      chalk.gray("  Active project: ") +
        chalk.yellow.bold(activeProject.name) +
        chalk.gray(` (${activeProject.repo})\n`),
    );
  }

  const selected = await select({
    message: "Select a project to be active:",
    choices: projects.map((p) => ({
      name: `${p.name} ${p.isPrivate ? chalk.yellow("[private]") : chalk.green("[public]")}`,
      value: p.projectId,
      when: () => projects.length > 0,
    })),
  });
  setActiveProject(selected);
  console.log(
    `Active project set to: ${chalk.yellow.bold(projects.find((p) => p.projectId === selected)?.name)}`,
  );
}
