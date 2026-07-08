import ora from "ora";
import chalk from "chalk";
import { confirm, input } from "@inquirer/prompts";
import { apiPost, apiGet } from "../lib/api";
import { getActiveProject, getConfig } from "../lib/config";
import { error, success, info } from "../utils/display";

interface Deployment {
  id: string;
  imageTag: string;
  status: string;
  createdAt: string;
}

export async function rollbackCommand() {
  const config = getConfig();
  const activeProject = getActiveProject();
  if (!config.token) {
    error("Not logged in. Run: autodeploy login");
    process.exit(1);
  }

  if (!activeProject?.projectId) {
    error("No project found. Run: autodeploy init");
    process.exit(1);
  }

  // fetch deployment history so user can see what they're rolling back to
  const spinner = ora("Fetching deployment history...").start();

  let deployments: Deployment[] = [];

  try {
    deployments = await apiGet<Deployment[]>(
      `/projects/${activeProject.projectId}/history`,
      config.token,
    );
    spinner.stop();
  } catch (err) {
    spinner.fail("Could not fetch history");
    error((err as Error).message);
    process.exit(1);
  }

  // need at least 2 deployments to rollback (current + previous)
  const successful = deployments.filter((d) => d.status === "SUCCESS");

  if (successful.length < 2) {
    error("No previous deployment to roll back to");
    process.exit(1);
  }

  // current = first, previous = second
  const current = successful[0];
  const previous = successful[1];

  console.log();
  console.log(`  Current:   ${chalk.red(current.imageTag)}`);
  console.log(`  Rollback to: ${chalk.green(previous.imageTag)}`);
  console.log();

  const confirmed = await confirm({
    message: `Roll back to ${previous.imageTag}?`,
    default: false,
  });

  if (!confirmed) {
    console.log(chalk.gray("Cancelled"));
    return;
  }

  const rollbackSpinner = ora("Rolling back...").start();

  try {
    await apiPost(`/projects/${activeProject.projectId}/rollback`, undefined, config.token);
    rollbackSpinner.succeed("Rollback triggered");
    console.log();
    info("Watch live logs with: " + chalk.cyan("autodeploy logs"));
  } catch (err) {
    rollbackSpinner.fail("Rollback failed");
    error((err as Error).message);
    process.exit(1);
  }
}
