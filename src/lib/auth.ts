// YOUR GitHub OAuth App client ID
// create one at: github.com/Settings → Developer Settings → OAuth Apps → New
// set Homepage URL to anything, Callback URL doesn't matter for device flow
const CLIENT_ID = "Ov23li8xKyxDU6LGkDQg"; // ← replace with your own client ID

interface DeviceCodeResponse {
  device_code: string;
  user_code: string; // the code user types at github.com/login/device
  verification_uri: string; // always "https://github.com/login/device"
  expires_in: number; // seconds until code expires (usually 900)
  interval: number; // how many seconds to wait between polls (usually 5)
}

// Step 1 — ask GitHub for a device code
// GitHub gives us: a code to show the user, and a device_code to poll with
export async function requestDeviceCode(): Promise<DeviceCodeResponse> {
  const res = await fetch("https://github.com/login/device/code", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      scope: "repo workflow read:packages",
      // repo    → lets CLI read/write files in user's repos (write the YAML)
      // workflow → specifically required to write .github/workflows/ files
    }),
  });

  if (!res.ok) throw new Error("Failed to start GitHub login");
  return res.json();
}

// Step 2 — poll GitHub every N seconds until user clicks Authorize
// returns the GitHub access token once the user approves
export async function pollForToken(
  deviceCode: string,
  intervalSeconds: number,
): Promise<string> {
  // keep polling forever until we get a token or a hard error
  while (true) {
    // wait the required interval before each poll
    // GitHub will rate-limit you if you poll too fast
    await sleep(intervalSeconds * 1000);

    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });

    const data = await res.json();

    // GitHub returns different error codes while the user hasn't clicked yet
    if (data.access_token) {
      return data.access_token; // ← done, user clicked Authorize
    }

    if (data.error === "authorization_pending") {
      continue; // user hasn't clicked yet, keep waiting
    }

    if (data.error === "slow_down") {
      // GitHub is asking us to back off — add 5 more seconds
      intervalSeconds += 5;
      continue;
    }

    if (data.error === "expired_token") {
      throw new Error("Login code expired. Please run autodeploy login again.");
    }

    if (data.error === "access_denied") {
      throw new Error("Login cancelled.");
    }

    // any other error
    throw new Error(`GitHub error: ${data.error}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
