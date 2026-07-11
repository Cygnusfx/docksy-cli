#!/usr/bin/env node
import dotenv from "dotenv";
dotenv.config();

import { Command } from "commander";

import { loginCommand } from "./commands/login";
import { logoutCommand } from "./commands/logout";
import { initCommand } from "./commands/init";
import { deployCommand } from "./commands/deploy";
import { statusCommand } from "./commands/status";
import { logsCommand } from "./commands/logs";
import { rollbackCommand } from "./commands/rollback";
import { stopCommand } from "./commands/stop";
import { deleteCommand } from "./commands/delete";
import { projectsCommand } from "./commands/projects";

process.on("uncaughtException", (err: Error) => {
  if (err.constructor.name === "ExitPromptError") {
    console.log("\nCancelled");
    process.exit(0);
  }
  console.error(err.message);
  process.exit(1);
});

const program = new Command();

program
  .name("docksy")
  .description("Deploy your apps from a single git push")
  .version("1.0.0");

program
  .command("login")
  .description("Login with your GitHub account")
  .action(loginCommand);

program
  .command("logout")
  .description("Log out and clear saved credentials")
  .action(logoutCommand);

program
  .command("init")
  .description("Set up a new project for deployment")
  .action(initCommand);

program
  .command("deploy")
  .description("Trigger a deployment manually")
  .action(deployCommand);

program
  .command("stop")
  .description("Stop the running container")
  .action(stopCommand);

program
  .command("delete")
  .description("Stop container and delete project")
  .action(deleteCommand);

program
  .command("status")
  .description("Check the status of your deployment")
  .action(statusCommand);

program
  .command("projects")
  .description("Manage your projects")
  .action(projectsCommand);

program
  .command("logs")
  .description("Stream live deployment logs")
  .action(logsCommand);

program
  .command("rollback")
  .description("Roll back to the previous deployment")
  .action(rollbackCommand);

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
