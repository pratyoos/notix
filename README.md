# Notix

Notix is a NestJS notification API and RabbitMQ worker. It delivers in-app notifications, SMTP email, Twilio SMS and ntfy push messages. PostgreSQL stores the inbox. Redis handles rate limits, unread counts and live updates across API instances.

## Start locally

Use Node 24, pnpm 12.30.1 and Docker Compose. Run these commands from the repository root. If you already have a .env file, merge the settings from .env.example.

```sh
pnpm install --frozen-lockfile
cp -n .env.example .env
# Set DB_PASSWORD in .env to the local POSTGRES_PASSWORD from compose.yaml before continuing.
docker compose up -d --wait
pnpm build
pnpm migrate
pnpm dev
```

The default process runs the API and worker together. For separate processes, replace `pnpm dev` with `pnpm start:api` and `pnpm start:worker` in separate terminals. Run migrations once before starting either process.

## Send a notification

In another terminal, register a local account and sign in. The example uses Node to extract the access token.

```sh
BASE=http://localhost:3000
ACCOUNT='{"email":"demo@example.test","password":"local-demo-123"}'
curl -fsS "$BASE/auth/register" -H 'Content-Type: application/json' -d "$ACCOUNT"
TOKEN=$(curl -fsS "$BASE/auth/login" -H 'Content-Type: application/json' -d "$ACCOUNT" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).access_token')
curl -i "$BASE/notifications/send" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"title":"Welcome","message":"Your inbox is ready"}'
curl -fsS "$BASE/notifications" -H "Authorization: Bearer $TOKEN"
```

A 202 response means RabbitMQ confirmed the publish. The inbox updates asynchronously. To try email with the first local account, add `"type":"email"` to the send body and open [Mailpit](http://localhost:28025). View queue depths in [RabbitMQ management](http://localhost:25674) with the local guest account.

## API

All notification routes require a bearer token. The authenticated account owns the inbox. Public registration grants only the user role.

| Method | Route | Result |
| --- | --- | --- |
| POST | /auth/register | Register with email and password |
| POST | /auth/login | Get a JWT |
| POST | /notifications/send | Queue one message for yourself |
| GET | /notifications | Latest 50 inbox entries |
| GET | /notifications/unread-count | Unread count across the inbox |
| PATCH | /notifications/:id/read | Mark one entry read, preserving the first read time |
| WS | /notifications/live | Receive created and read events |
| GET | /health | API liveness |
| GET | /health/ready | Dependency checks, workers and queue depths |

Existing examples at /, /protected-hello and /admin-only remain available.

## Verify

Run `pnpm check` for TypeScript, lint and unit tests. With Compose running, use `pnpm test:e2e` for a build and integration tests. These start separate API and worker processes, use a temporary database and queues, and send test mail to Mailpit. They need local port 23177 available. Stop development infrastructure with `docker compose down`.


## Author

Made with ❤️ by [Pratyoos](https://github.com/pratyoos)
