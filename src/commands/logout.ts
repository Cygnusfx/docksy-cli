import { clearConfig, getConfig } from "../lib/config";
import { success, error } from "../utils/display";

export async function logoutCommand() {
  const config = getConfig();

  if (!config.token) {
    error("Not logged in");
    return;
  }

  clearConfig();
  success("Logged out successfully");
}
