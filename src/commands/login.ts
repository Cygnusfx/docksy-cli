import ora from "ora";
import chalk from "chalk";
import { requestDeviceCode, pollForToken } from "../lib/auth";
import { apiGet, apiPost } from "../lib/api";
import { saveToken, getConfig, saveProjects } from "../lib/config";
import { success, error, banner } from "../utils/display";

export async function loginCommand() {
  banner();

  // if already logged in, tell them and exit early
  const existing = getConfig();
  if (existing.token) {
    console.log(
      chalk.yellow(`Already logged in as ${chalk.bold(existing.username)}`),
    );
    console.log(chalk.gray("Run autodeploy logout to switch accounts\n"));
    return;
  }

  // Step 1: get device code from GitHub
  const spinner = ora("Connecting to GitHub...").start();

  let deviceData;
  try {
    deviceData = await requestDeviceCode();
    spinner.stop();
  } catch (err) {
    spinner.fail("Could not connect to GitHub");
    error((err as Error).message);
    process.exit(1);
  }

  // Step 2: show the user what to do
  console.log("\n  " + chalk.bold("Open this URL in your browser:"));
  console.log("  " + chalk.cyan(deviceData.verification_uri));
  console.log("\n  " + chalk.bold("Enter this code when prompted:"));
  console.log("  " + chalk.yellow.bold(deviceData.user_code));
  console.log();

  // Step 3: poll until user clicks Authorize
  const pollSpinner = ora(
    "Waiting for you to authorize in the browser...",
  ).start();

  let githubToken: string;
  try {
    githubToken = await pollForToken(
      deviceData.device_code,
      deviceData.interval,
    );
    pollSpinner.stop();
  } catch (err) {
    pollSpinner.fail("Authorization failed");
    error((err as Error).message);
    process.exit(1);
  }

  // Step 4: send GitHub token to YOUR backend
  const backendSpinner = ora("Logging in...").start();

  try {
    const res = await apiPost<{ token: string; githubUsername: string }>(
      "/auth/verify",
      { githubToken },
    );

    saveToken(res.token, githubToken, res.githubUsername);

    const projects = await apiGet<
      {
        projectId: string;
        deploySecret: string;
        name: string;
        repo: string;
        isPrivate: boolean;
      }[]
    >("/projects");

    saveProjects(projects);

    backendSpinner.stop();
    success(`Logged in as ${chalk.bold(res.githubUsername)}\n`);
  } catch (err) {
    backendSpinner.fail("Login failed");
    error((err as Error).message);
    process.exit(1);
  }
}
