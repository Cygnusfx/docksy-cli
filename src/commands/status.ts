import chalk from "chalk";
import ora from "ora";
import { apiGet } from "../lib/api";
import { getActiveProject, getConfig } from "../lib/config";
import { error, banner } from "../utils/display";

interface StatusResponse {
  name: string;
  running: boolean;
  imageTag: string;
  lastDeploy: string;
  status: string;
}

export async function statusCommand() {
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

  const spinner = ora("Fetching status...").start();

  try {
    const data = await apiGet<StatusResponse>(
      `/projects/${activeProject?.projectId}/status`,
      config.token
      
    );
    spinner.stop();

    banner();
    console.log(chalk.bold("  Project status\n"));
    console.log(`  Name:         ${chalk.cyan(data.name)}`);
    console.log(
      `  Container:    ${data.running ? chalk.green("● running") : chalk.red("● stopped")}`,
    );
    console.log(`  Last deploy:  ${chalk.gray(data.lastDeploy ?? "never")}`);
    console.log(`  Image:        ${chalk.gray(data.imageTag ?? "none")}`);
    console.log(
      `  Status:       ${
        data.status === "SUCCESS"
          ? chalk.green(data.status)
          : data.status === "FAILED"
            ? chalk.red(data.status)
            : data.status === "RUNNING"
              ? chalk.yellow(data.status)
              : chalk.gray(data.status ?? "unknown")
      }`,
    );
    console.log();
  } catch (err) {
    spinner.fail("Could not fetch status");
    error((err as Error).message);
    process.exit(1);
  }
}
