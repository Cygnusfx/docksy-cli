# Docksy 🚀

> Deploy applications to any cloud VM with automatic GitHub Actions, Docker, and SSH-based deployments.

[![npm version](https://img.shields.io/npm/v/docksy-cli.svg)](https://www.npmjs.com/package/docksy-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## ⚠️ Project Status

This is a personal portfolio project showcasing full-stack and DevOps engineering concepts.

The public backend is currently offline because I do not have the resources to keep a cloud VM running continuously. As a result, commands requiring the backend (`init`, `deploy`, `logs`, `status`, `rollback`, `stop`, `delete`) cannot be demonstrated against a live server at this time.

---

## What is docksy?

Docksy is a developer CLI tool that automates the entire deployment pipeline from your laptop to a cloud VM. Think of it as a lightweight personal version of Vercel or Railway — but for any cloud VM you already own.

**Once your project has been configured with `docksy init`, every push to `main` triggers:**

```
git push origin main
       ↓
GitHub Actions builds your Docker image
       ↓
Pushes image to GitHub Container Registry (GHCR)
       ↓
Notifies the docksy backend via webhook
       ↓
Backend connects to your VM over SSH
       ↓
docker pull → docker stop → docker run
       ↓
Live logs stream to your terminal in real time
```

---

## Features

- **One-command setup** — `docksy init` writes the GitHub Actions workflow, sets secrets, and generates a Dockerfile automatically
- **Auto-detected repo visibility** — private repos get GHCR credentials configured automatically, public repos need nothing extra
- **Live log streaming** — watch your deploy happen line by line in the terminal via WebSocket
- **Multi-project support** — manage multiple projects and switch between them with `docksy projects`
- **Rollback in one command** — `docksy rollback` redeploys the last successful image
- **Secure by design** — SSH keys encrypted with AES-256 at rest, per-project deploy secrets, JWT auth
- **Works with any cloud VM** — AWS EC2, Azure, DigitalOcean, Hetzner, anything with SSH access and Docker installed

---

## Installation

```bash
npm install -g docksy-cli
```

---

## Commands

```
docksy login       Login with your GitHub account (OAuth device flow)
docksy logout      Log out and clear saved credentials
docksy init        Set up a new project — writes YAML, Dockerfile, sets secrets
docksy deploy      Trigger a manual deployment
docksy logs        Stream live deployment logs
docksy status      Check if your container is running on the VM
docksy rollback    Roll back to the previous successful deployment
docksy stop        Stop the running container without deleting anything
docksy projects    List all projects and switch active project
docksy delete      Delete the project and its deployment history
```

---

## Quick Start

```bash
# 1. Install
npm install -g docksy-cli

# 2. Login with GitHub
docksy login

# 3. Set up your project (run from inside your repo)
docksy init

# 4. Watch it happen
docksy logs

# 5. Check status
docksy status
```
After `docksy init`, your repository is fully configured for automatic deployments.

From now on, every push to the configured branch automatically builds and deploys your application:

```bash
git add .
git commit -m "first deploy"
git push origin main
```

---

## What docksy init does

When you run `docksy init`, it:

1. Fetches your GitHub repos and shows them with public/private labels
2. Asks for your VM IP, SSH username, SSH key path, and app port
3. Asks what kind of app you have (Node.js, Python, Go, or existing Dockerfile)
4. Creates the project in the docksy backend
5. Writes `.github/workflows/docksy_deploy.yml` into your repo via GitHub API
6. Writes a `Dockerfile` into your repo if you don't have one
7. Sets `DOCKSY_SECRET` and `DOCKSY_PROJECT_ID` as GitHub Actions secrets
8. For private repos: sets `GHCR_TOKEN` so your VM can pull the image

From this point, every `git push origin main` triggers a full deploy automatically.

---

## Prerequisite:

`docksy init` must be run inside an existing Git repository that has already been pushed to GitHub. Docksy configures the repository remotely using the GitHub API and does not require an additional setup commit.

---


## VM Requirements

Your cloud VM needs:

- SSH access (port 22 open)
- Docker installed (`sudo apt install docker.io`)
- A user with Docker permissions (`sudo usermod -aG docker $USER`)

That's it. docksy handles everything else.

---

## Tech Stack

**CLI**

- Node.js + TypeScript
- Commander.js — command routing
- Inquirer.js — interactive prompts
- Chalk + Ora — terminal styling and spinners
- `ws` — WebSocket client for live log streaming
- `@octokit/rest` — GitHub API (write workflow YAML, set secrets)

**Backend**

- Node.js + TypeScript + Express
- Prisma ORM + PostgreSQL (Supabase)
- `ssh2` — SSH execution on remote VMs
- `ws` — WebSocket server for log broadcasting
- `jsonwebtoken` — JWT session auth
- Node.js `crypto` — AES-256 SSH key encryption

**Infrastructure**

- GitHub Actions — CI/CD pipeline
- GitHub Container Registry (GHCR) — Docker image storage
- Any cloud VM with Docker — deployment target

---

## Security

- SSH private keys are encrypted with AES-256 before being stored in the database and decrypted in memory only during deployment
- Webhook endpoints are protected by a per-project randomly generated `deploySecret` — not the user's JWT
- GitHub tokens are stored locally at `~/.docksy/config.json` with `0o600` file permissions (owner read/write only)
- The current implementation communicates over HTTP. HTTPS/TLS is planned for a future release and should be used before deploying a publicly accessible backend.

---

## Project Structure

```
docksy (CLI)
├── src/
│   ├── index.ts              entry point, command registration
│   ├── commands/
│   │   ├── login.ts          GitHub OAuth device flow
│   │   ├── init.ts           project setup wizard
│   │   ├── deploy.ts         manual deploy trigger
│   │   ├── logs.ts           WebSocket log streaming
│   │   ├── status.ts         container health check
│   │   ├── rollback.ts       redeploy previous image
│   │   ├── stop.ts           stop container
│   │   ├── projects.ts       list and switch projects
│   │   └── delete.ts         delete project and history
│   ├── lib/
│   │   ├── api.ts            HTTP client for backend
│   │   ├── auth.ts           GitHub device flow logic
│   │   ├── config.ts         local config read/write
│   │   └── github.ts         Octokit — YAML write, secrets
│   └── utils/
│       └── display.ts        chalk helpers
```

---

## Author

**Jatin Anand**

- GitHub: [@Cygnusfx](https://github.com/Cygnusfx)

---

## License

MIT
