import WebSocket from "ws";
import chalk from "chalk";
import { getActiveProject, getConfig } from "../lib/config";
import { error, info } from "../utils/display";

export async function logsCommand() {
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

  const backendUrl = (process.env.BACKEND_URL ?? "http://localhost:3000")
    .replace("http://", "ws://")
    .replace("https://", "wss://");

  const wsUrl = `${backendUrl}/logs?projectId=${activeProject?.projectId}&token=${config.token}`;

  info("Connecting to log stream... (Ctrl+C to stop)\n");

  const ws = new WebSocket(wsUrl);

  ws.on("open", () => {
    console.log(chalk.gray("─── log stream started ───\n"));
  });

  ws.on("message", (data) => {
    const line = data.toString();

    if (line === "DEPLOY_COMPLETE") {
      console.log();
      console.log(chalk.green("✓ Deployment complete"));
      ws.close();
      return;
    }

    if (line === "DEPLOY_FAILED") {
      console.log();
      console.log(chalk.red("✗ Deployment failed"));
      ws.close();
      return;
    }

    // colour lines differently based on content
    if (line.includes("[stderr]")) {
      console.log(chalk.yellow(line));
    } else if (line.toLowerCase().includes("error")) {
      console.log(chalk.red(line));
    } else {
      console.log(chalk.gray(line));
    }
  });

  ws.on("error", (err) => {
    error(`WebSocket error: ${err.message}`);
    process.exit(1);
  });

  ws.on("close", () => {
    console.log(chalk.gray("\n─── log stream ended ───"));
    process.exit(0);
  });

  // keep the process alive until WebSocket closes
  // without this, Node would exit immediately since there's no other work
  process.on("SIGINT", () => {
    console.log("\n");
    ws.close();
  });
}
