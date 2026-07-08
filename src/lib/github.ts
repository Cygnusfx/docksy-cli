import { Octokit } from "@octokit/rest";
import sodium from "libsodium-wrappers";

// creates an Octokit instance authenticated with the user's GitHub token
// token comes from the device flow in auth.ts
function getOctokit(token: string) {
  return new Octokit({ auth: token });
}

// parses "yourname/my-repo" into { owner: "yourname", repo: "my-repo" }
function parseRepo(repo: string): { owner: string; repo: string } {
  const [owner, name] = repo.split("/");
  return { owner, repo: name };
}

// lists all repos the user has access to
// used in the init wizard so user can pick from a dropdown
export async function listUserRepos(
  token: string,
): Promise<{ full_name: string; private: boolean }[]> {
  const octokit = getOctokit(token);
  const { data } = await octokit.repos.listForAuthenticatedUser({
    sort: "updated",
    per_page: 50,
  });
  return data.map((r) => ({
    full_name: r.full_name,
    private: r.private,
  })); // [{ full_name: "yourname/repo1", private: false }, { full_name: "yourname/repo2", private: true }]
}

// writes the GitHub Actions deploy.yml into the user's repo
// if the file already exists, updates it (needs the sha)
export async function writeWorkflowFile(
  token: string,
  repo: string,
  projectId: string,
  backendUrl: string,
  isPrivate: boolean,
  githubUsername: string,
): Promise<void> {
  const octokit = getOctokit(token);
  const { owner, repo: repoName } = parseRepo(repo);

  const yamlContent = generateWorkflowYaml(
    backendUrl,
    projectId,
    isPrivate,
    githubUsername,
  );
  const filePath = ".github/workflows/autodeploy.yml";

  // check if file already exists — if it does, we need its sha to update it
  let sha: string | undefined;
  try {
    const { data } = await octokit.repos.getContent({
      owner,
      repo: repoName,
      path: filePath,
    });
    // data could be an array (directory) or object (file)
    if (!Array.isArray(data) && data.type === "file") {
      sha = data.sha;
    }
  } catch {
    // file doesn't exist yet — sha stays undefined, which means create new
  }

  await octokit.repos.createOrUpdateFileContents({
    owner,
    repo: repoName,
    path: filePath,
    message: sha
      ? "chore: update autodeploy workflow"
      : "chore: add autodeploy workflow",
    content: Buffer.from(yamlContent).toString("base64"), // GitHub API requires base64
    sha, // undefined = create, string = update existing
  });
}

// sets a GitHub Actions secret in the user's repo
// GitHub requires secrets to be encrypted with the repo's public key
// before sending — that's what libsodium does here
export async function setRepoSecret(
  token: string,
  repo: string,
  secretName: string,
  secretValue: string,
): Promise<void> {
  const octokit = getOctokit(token);
  const { owner, repo: repoName } = parseRepo(repo);

  // step 1 — get the repo's public key (GitHub uses this to encrypt secrets)
  const { data: keyData } = await octokit.actions.getRepoPublicKey({
    owner,
    repo: repoName,
  });

  // step 2 — encrypt the secret value using libsodium
  await sodium.ready;
  const binKey = sodium.from_base64(
    keyData.key,
    sodium.base64_variants.ORIGINAL,
  );
  const binSecret = sodium.from_string(secretValue);
  const encrypted = sodium.crypto_box_seal(binSecret, binKey);
  const encryptedBase64 = sodium.to_base64(
    encrypted,
    sodium.base64_variants.ORIGINAL,
  );

  // step 3 — send the encrypted secret to GitHub
  await octokit.actions.createOrUpdateRepoSecret({
    owner,
    repo: repoName,
    secret_name: secretName,
    encrypted_value: encryptedBase64,
    key_id: keyData.key_id,
  });
}

// writes a Dockerfile to the root of the repo if one doesn't exist yet
export async function writeDockerfile(
  token: string,
  repo: string,
  appType: string,
  port: number,
): Promise<void> {
  const octokit = getOctokit(token);
  const { owner, repo: repoName } = parseRepo(repo);

  // check if Dockerfile already exists — if it does, don't overwrite it
  try {
    await octokit.repos.getContent({
      owner,
      repo: repoName,
      path: "Dockerfile",
    });
    // if we get here, file exists — skip writing
    return;
  } catch {
    // doesn't exist — write one
  }

  const content = generateDockerfile(appType, port);

  await octokit.repos.createOrUpdateFileContents({
    owner,
    repo: repoName,
    path: "Dockerfile",
    message: "chore: add Dockerfile for autodeploy",
    content: Buffer.from(content).toString("base64"),
  });
}

function generateDockerfile(appType: string, port: number): string {
  switch (appType) {
    case "node-npm":
      return `FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE ${port}
CMD ["node", "src/index.js"]
`;
    case "node-ts":
      return `FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE ${port}
CMD ["node", "dist/index.js"]
`;
    case "python":
      return `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE ${port}
CMD ["python", "app.py"]
`;
    case "go":
      return `FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY go.* ./
RUN go mod download
COPY . .
RUN go build -o main .

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/main .
EXPOSE ${port}
CMD ["./main"]
`;
    default:
      return `FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE ${port}
CMD ["npm", "start"]
`;
  }
}
function generateWorkflowYaml(
  backendUrl: string,
  projectId: string,
  isPrivate: boolean,
  githubUsername: string,
): string {
  const privateLoginStep = isPrivate
    ? `
      - name: Store GHCR credentials in deploy payload
        run: echo "Private repo — GHCR_TOKEN secret used by VM for docker pull"
`
    : "";
  return `name: Autodeploy

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - uses: actions/checkout@v4

      - name: Set lowercase repo name
        run: echo "REPO_LOWER=\$(echo \${{ github.repository }} | tr '[:upper:]' '[:lower:]')" >> $GITHUB_ENV
      
      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Login to GitHub Container Registry
        uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}

      - name: Build and push Docker image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          platforms: linux/amd64,linux/arm64
          tags: ghcr.io/\${{ env.REPO_LOWER }}:\${{ github.sha }}
${privateLoginStep}
      - name: Notify autodeploy backend
        run: |
          curl -X POST ${backendUrl}/projects/webhook/${projectId} \\
            -H "Content-Type: application/json" \\
            -H "Authorization: Bearer \${{ secrets.AUTODEPLOY_SECRET }}" \\
            -d '{"image":"ghcr.io/\${{ env.REPO_LOWER }}:\${{ github.sha }}","isPrivate":${isPrivate},"ghcrUsername":"${githubUsername}"}'
`;
}
