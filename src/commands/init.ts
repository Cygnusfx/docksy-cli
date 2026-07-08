import { input, confirm, select, checkbox } from "@inquirer/prompts";
import { apiPost } from "../lib/api";
import ora from "ora";
import { getConfig, saveProject, saveProjectId } from "../lib/config";
import {
  listUserRepos,
  setRepoSecret,
  writeDockerfile,
  writeWorkflowFile,
} from "../lib/github";
import { error, info, success } from "../utils/display";
import chalk from "chalk";
import fs from "fs";

export async function initCommand() {
  // ── guard: must be logged in ─────────────────────────────────────────────
  const config = getConfig();
  if (!config.token || !config.githubToken) {
    error("Not logged in. Run: autodeploy login");
    process.exit(1);
  }

  console.log(chalk.bold.blue("\n  autodeploy — set up a new project\n"));

  // ── Step 1: fetch their repos from GitHub for the dropdown ───────────────
  const repoSpinner = ora("Fetching your GitHub repos...").start();
  let repos: { full_name: string; private: boolean }[] = [];

  try {
    repos = await listUserRepos(config.githubToken);
    repoSpinner.stop();
  } catch (err) {
    repoSpinner.fail("Could not fetch repos");
    error((err as Error).message);
    process.exit(1);
  }

  // ── Step 2: ask all questions ─────────────────────────────────────────────
  const projectName = await input({
    message: "Enter the project name:",
    validate: (input) => {
      if (input.trim() === "") {
        return "Project name cannot be empty";
      }
      return true;
    },
  });
  const repoList = await select({
    message: "Select the GitHub repository to deploy from:",
    choices: repos.map((r) => ({
      // show [private] or [public] label so user knows
      name: `${r.full_name} ${r.private ? chalk.yellow("[private]") : chalk.green("[public]")}`,
      value: r.full_name,
      when: () => repos.length > 0,
    })),
  });
  console.log(chalk.gray(`  Selected repo: ${repoList}`));
  if (repoList.length === 0) {
    error("No GitHub repositories found. Please create a repository first.");
    process.exit(1);
  }
  let githubRepo = repoList;
  if (!repoList) {
    githubRepo = await input({
      message: "Enter the GitHub repository (owner/name):",
      validate: (val: string) =>
        /^[^/]+\/[^/]+$/.test(val) || "Format must be owner/repo-name",
    });
  }
  const vmIp = await input({
    message: "Enter the VM IP address:",
    validate: (val: string) =>
      /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(val) ||
      "Enter a valid IP address",
  });
  const sshUsername = await input({
    message: "Enter the SSH username:",
    validate: (input) => {
      if (input.trim() === "") {
        return "SSH username cannot be empty";
      }
      return true;
    },
  });
  const sshKeyPath = await input({
    message: "Path to your SSH private key:'",
    default: "~/.ssh/id_rsa",
    validate: (val: string) => {
      // expand ~ to actual home directory
      const expanded = val.replace(
        "~",
        process.env.HOME ?? process.env.USERPROFILE ?? "",
      );
      return fs.existsSync(expanded) || `File not found: ${expanded}`;
    },
  });
  const port = await input({
    message: "Enter the port number:",
    validate: (input) => {
      if (input.trim() === "") {
        return "Port number cannot be empty";
      }
      const portNumber = parseInt(input);
      if (isNaN(portNumber) || portNumber < 1 || portNumber > 65535) {
        return "Invalid port number. Please enter a number between 1 and 65535.";
      }
      return true;
    },
  });
  const appType = await select({
    message: "Select the type of your application:",
    choices: [
      { name: "Node.js (JavaScript, npm start)", value: "node-npm" },
      { name: "Node.js (TypeScript, builds to dist/)", value: "node-ts" },
      { name: "Python", value: "python" },
      { name: "Go", value: "go" },
      { name: "I already have a Dockerfile", value: "existing" },
    ],
  });

  // detect visibility automatically from what GitHub told us — no asking
  const selectedRepo = repos.find((r) => r.full_name === githubRepo);
  const isPrivate = selectedRepo?.private ?? false;

  if (isPrivate) {
    console.log();
    console.log(
      chalk.yellow(
        "  ⚠  Private repo detected — your GitHub token will be used",
      ),
    );
    console.log(
      chalk.gray("     by your VM to pull the image from GHCR automatically\n"),
    );
  }

  // ── Step 3: read SSH key file content from disk ───────────────────────────
  const expandedKeyPath = sshKeyPath.replace(
    "~",
    process.env.HOME ?? process.env.USERPROFILE ?? "",
  );

  let sshPrivateKey: string;
  try {
    sshPrivateKey = fs.readFileSync(expandedKeyPath, "utf-8");
  } catch {
    error(`Could not read SSH key at: ${expandedKeyPath}`);
    process.exit(1);
  }

  // ── Step 4: create project in your backend ────────────────────────────────
  const createSpinner = ora("Creating project...").start();

  let projectId: string;
  let deploySecret: string;

  try {
    const res = await apiPost<{ projectId: string; deploySecret: string }>(
      "/projects",
      {
        name: projectName,
        repo: githubRepo || repoList,
        vmIp: vmIp,
        sshUsername: sshUsername,
        sshPrivateKey: sshPrivateKey.replace(/\n/g, "\\n"), // escape newlines for JSON
        port: parseInt(port),
        isPrivate,
        ...(isPrivate
          ? { ghcrToken: config.githubToken, ghcrUsername: config.username }
          : {}),
      },
    );
    projectId = res.projectId;
    deploySecret = res.deploySecret;
    createSpinner.succeed("Project created in backend");
  } catch (err) {
    createSpinner.fail("Failed to create project");
    error((err as Error).message);
    process.exit(1);
  }

  // save projectId locally so other commands (status, logs, rollback) can use it
  saveProject({
    projectId,
    deploySecret,
    name: projectName,
    repo: githubRepo || repoList,
    isPrivate,
  });

  // ── Step 5: write GitHub Actions workflow YAML to the repo ────────────────
  const yamlSpinner = ora("Writing deploy workflow to your repo...").start();

  try {
    await writeWorkflowFile(
      config.githubToken,
      githubRepo,
      projectId,
      process.env.BACKEND_URL ?? "http://localhost:3000",
      isPrivate,
      config.username ?? "",
    );
    yamlSpinner.succeed("Created .github/workflows/autodeploy.yml");
  } catch (err) {
    yamlSpinner.fail("Failed to write workflow file");
    error((err as Error).message);
    process.exit(1);
  }

  // ── Step 5b: write Dockerfile if user doesn't already have one ───────────
  if (appType !== "existing") {
    const dockerSpinner = ora("Writing Dockerfile to your repo...").start();
    try {
      await writeDockerfile(
        config.githubToken,
        githubRepo || repoList,
        appType,
        parseInt(port),
      );
      dockerSpinner.succeed("Dockerfile added to repo root");
    } catch (err) {
      dockerSpinner.fail("Failed to write Dockerfile");
      error((err as Error).message);
      process.exit(1);
    }
  } else {
    console.log(chalk.gray("  Skipping Dockerfile — using your existing one"));
  }

  // ── Step 6: set both GitHub Actions secrets ───────────────────────────────
  const secretSpinner = ora("Setting GitHub Actions secrets...").start();

  try {
    // this is the secret that your backend checks on the webhook
    await setRepoSecret(
      config.githubToken,
      githubRepo,
      "AUTODEPLOY_SECRET",
      deploySecret,
    );
    // this is the projectId so the webhook knows which project is deploying
    await setRepoSecret(
      config.githubToken,
      githubRepo,
      "AUTODEPLOY_PROJECT_ID",
      projectId,
    );
    secretSpinner.succeed("GitHub Actions secrets set");
  } catch (err) {
    secretSpinner.fail("Failed to set secrets");
    error((err as Error).message);
    process.exit(1);
  }

  // ── Done ──────────────────────────────────────────────────────────────────
  console.log();
  success("Project is ready!");
  console.log();
  info(`Project ID: ${chalk.bold(projectId)}`);
  info(`Repo:       ${chalk.bold(githubRepo)}`);
  console.log();
  console.log(chalk.bold("  Next step:"));
  console.log(
    chalk.gray(
      "  Push to main branch and your app will deploy automatically\n",
    ),
  );
  console.log(
    chalk.gray("  Watch it happen:  ") + chalk.cyan("autodeploy logs"),
  );
  console.log(
    chalk.gray("  Check status:     ") + chalk.cyan("autodeploy status\n"),
  );
}
