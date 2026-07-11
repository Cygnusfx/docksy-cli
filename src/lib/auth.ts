const CLIENT_ID = "your_client_id"; // ← replace with your own client ID

interface DeviceCodeResponse {
  device_code: string;
  user_code: string; // the code user types at github.com/login/device
  verification_uri: string; // "https://github.com/login/device"
  expires_in: number; // seconds until code expires (usually 900)
  interval: number; // seconds to wait between polls (usually 5)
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
    }),
  });

  if (!res.ok) throw new Error("Failed to start GitHub login");
  return res.json();
}

export async function pollForToken(
  deviceCode: string,
  intervalSeconds: number,
): Promise<string> {
  // keep polling forever until we get a token or a hard error
  while (true) {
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

    if (data.access_token) {
      return data.access_token;
    }

    if (data.error === "authorization_pending") {
      continue; // user hasn't clicked yet, keep waiting
    }

    if (data.error === "slow_down") {
      intervalSeconds += 5;
      continue;
    }

    if (data.error === "expired_token") {
      throw new Error("Login code expired. Please run docksy login again.");
    }

    if (data.error === "access_denied") {
      throw new Error("Login cancelled.");
    }

    throw new Error(`GitHub error: ${data.error}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
