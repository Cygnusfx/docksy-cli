import chalk from "chalk";
import ora from "ora";
import { confirm } from "@inquirer/prompts";
import { apiPost } from "../lib/api";
import { getConfig, getActiveProject } from "../lib/config";
import { error, success, info } from "../utils/display";

export async function stopCommand() {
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
  info(`Active project: ${chalk.bold(project.name)} (${project.repo})`);
  console.log();
  console.log(
    chalk.yellow("  This will stop the running container on your VM."),
  );
  console.log(chalk.gray("  Your project and deploy history will be kept."));
  console.log(chalk.gray("  Restart anytime with: autodeploy deploy"));
  console.log();

  const confirmed = await confirm({
    message: `Stop container for "${project.name}"?`,
    default: false,
  });

  if (!confirmed) {
    console.log(chalk.gray("Cancelled"));
    return;
  }

  const spinner = ora("Stopping container...").start();

  try {
    const res: { message: string; depStatus: string } = await apiPost(
      `/projects/${project.projectId}/stop`,
    );
    res.depStatus === "STOPPED"
      ? spinner.succeed("Container is already stopped")
      : spinner.succeed("Container is stopped");
    console.log();
    res.depStatus === "STOPPED"
      ? success(`"${project.name}" is already stopped`)
      : success(`"${project.name}" is now stopped`);
    console.log(
      chalk.gray("  Restart with: ") + chalk.cyan("autodeploy deploy\n"),
    );
  } catch (err) {
    spinner.fail("Stop failed");
    error((err as Error).message);
    process.exit(1);
  }
}
