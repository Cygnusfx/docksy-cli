#!/usr/bin/env node
// ↑ this first line is called a "shebang" — it tells the OS
// "run this file with Node.js" when someone types "autodeploy" in their terminal
// without it, the OS wouldn't know how to execute the file

import dotenv from "dotenv";
dotenv.config(); // load .env FIRST, before anything else
// so BACKEND_URL is available when any command imports api.ts

import { Command } from "commander";

// import each command's function
// these files don't exist yet — we'll build them one by one
// but we import them here so commander knows what to call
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
  // anything else is a real error — print and exit with error code
  console.error(err.message);
  process.exit(1);
});

// create the root program — this is the "autodeploy" part of every command
const program = new Command();

program
  .name("autodeploy")
  .description("Deploy your apps from a single git push")
  .version("1.0.0");

// ─── Register commands ────────────────────────────────────────────────────────
// Each .command() block tells commander:
// - what the command is called
// - what it does (shows in --help)
// - what function to run when the user types it

program
  .command("login")
  .description("Login with your GitHub account")
  .action(loginCommand);
// when user types: autodeploy login
// commander calls: loginCommand()

program
  .command("logout")
  .description("Log out and clear saved credentials")
  .action(logoutCommand);
// when user types: autodeploy login
// commander calls: loginCommand()

program
  .command("init")
  .description("Set up a new project for deployment")
  .action(initCommand);
// when user types: autodeploy init
// commander calls: initCommand()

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

// ─── Parse ────────────────────────────────────────────────────────────────────
// This is the line that actually reads what the user typed.
// process.argv contains the raw command line, e.g:
// ["node", "dist/index.js", "login"]
// commander reads the third item onwards and matches it to a registered command
program.parse(process.argv);

// if the user types just "autodeploy" with no command, show help
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
