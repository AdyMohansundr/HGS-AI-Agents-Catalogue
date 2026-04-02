# HGS Joanna Assistants

Standalone frontend inspired by `HGS-Digital-Workers`, but wired to the AgentX API instead of local assistant configuration.

## Current scope

- One digital solution: **Human Relation Digital Solution**
- One assistant: **Joanna**
- Chat requests are proxied through `POST /api/assistant`

## Setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables:

```bash
cp .env.example .env.local
```

Add auth and URL in `.env.local`:

```env
AGENTX_API_URL=https://agentx-dev.hgsdigital.com/api/v1/airunner
AGENTX_ACCESS_TOKEN=YOUR_ACCESS_TOKEN_HERE
AGENTX_ID_TOKEN=YOUR_ID_TOKEN_HERE
# Optional legacy auth fallback
AGENTX_API_KEY=YOUR_API_KEY_HERE
```

`AGENTX_API_URL` is optional, but recommended so you can point the app to the correct environment endpoint without code changes.

3. Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## API flow

Frontend sends user messages to:

- `POST /api/assistant` (internal Next.js route)

Server route then calls:

- `AGENTX_API_URL` when set, otherwise:
- `https://agentx-dev.hgsdigital.com/api/v1/airunner`

with payload:

- `assistant_id`
- `project_name`
- `session_id`
- `message`

Auth headers are sent from server env in this order:

- Preferred: `Authorization: Bearer <AGENTX_ACCESS_TOKEN>` + `idtoken: <AGENTX_ID_TOKEN>`
- Fallback (legacy): `x-api-key: <AGENTX_API_KEY>`
