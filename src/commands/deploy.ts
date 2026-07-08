import ora from "ora";
import chalk from "chalk";
import { confirm, input } from "@inquirer/prompts";
import { apiPost } from "../lib/api";
import { getActiveProject, getConfig } from "../lib/config";
import { error, success, info } from "../utils/display";

export async function deployCommand() {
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

  const confirmed = await confirm({
    message: "Trigger a manual deployment now?",
    default: false,
  });

  if (!confirmed) {
    console.log(chalk.gray("Cancelled"));
    return;
  }

  // ask for the image tag to deploy
  const imageTag = await input({
    message: "Docker image tag to deploy:",
    validate: (val: string) =>
      val.trim().length > 0 || "Image tag cannot be empty",
  });

  const spinner = ora("Triggering deployment...").start();
  const project = getActiveProject();

  try {
    await apiPost(
      `/projects/webhook/${activeProject?.projectId}`,
      { image: imageTag },
      project?.deploySecret, // use the deploy secret for this project
    );
    spinner.succeed("Deployment triggered");
    console.log();
    info("Watch live logs with: " + chalk.cyan("autodeploy logs"));
  } catch (err) {
    spinner.fail("Failed to trigger deployment");
    error((err as Error).message);
    process.exit(1);
  }
}
