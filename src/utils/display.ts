import chalk from "chalk";

export const success = (msg: string) => console.log(chalk.green(`✓ ${msg}`));
export const error = (msg: string) => console.log(chalk.red(`✗ ${msg}`));
export const info = (msg: string) => console.log(chalk.cyan(`ℹ ${msg}`));
export const warn = (msg: string) => console.log(chalk.yellow(`⚠ ${msg}`));
export const dim = (msg: string) => console.log(chalk.gray(msg));

export const banner = () => {
  console.log(chalk.bold.blue("\n  autodeploy v1.0\n"));
};
