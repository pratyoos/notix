# Notix

**Add in-app, email, SMS and push notifications to any app with one API.**

Notix is a notification service you can host yourself and share with other developers. Each one gets an account, API keys and their own separate data.

```sh
curl https://your-notix-server/v1/messages \
  -H "X-API-Key: $NOTIX_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"recipient":"customer-42","type":"email","title":"Order shipped","message":"It arrives on Friday"}'
```

## Where do you want to start?

| I want to... | Go to |
| --- | --- |
| Send notifications from my app | [Use the API](#use-the-api) |
| Try Notix on my computer | [Run it locally](#run-it-locally) |
| Put it online for other people | [Host it for others](#host-it-for-others) |
| Change the code | [Work on the code](#work-on-the-code) |

## Use the API

You need the address of a running Notix server. The examples use `http://localhost:3000`. Every server also has this guide at `/docs/`, with its own address already filled in, and an API reference at `/reference` where you can try requests.

**1. Create an account and sign in**

```sh
NOTIX=http://localhost:3000
LOGIN='{"email":"you@example.com","password":"change-this-password"}'
curl $NOTIX/auth/register -H 'Content-Type: application/json' -d "$LOGIN"
curl $NOTIX/auth/login -H 'Content-Type: application/json' -d "$LOGIN"
```

**2. Create an API key.** Use the `access_token` from the last response. The key is only shown once.

```sh
TOKEN='paste-your-token-here'
curl $NOTIX/api-keys -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"name":"my-app"}'
```

**3. Save one of your users, then send to them**

```sh
NOTIX_KEY='paste-your-key-here'
curl -X PUT $NOTIX/v1/recipients/customer-42 -H "X-API-Key: $NOTIX_KEY" \
  -H 'Content-Type: application/json' -d '{"email":"sam@example.com"}'
curl $NOTIX/v1/messages -H "X-API-Key: $NOTIX_KEY" \
  -H 'Content-Type: application/json' -d '{"recipient":"customer-42","message":"Hello from my app"}'
```

**4. Check that it was delivered**

```sh
curl "$NOTIX/v1/messages?recipient=customer-42" -H "X-API-Key: $NOTIX_KEY"
```

> [!IMPORTANT]
> Keep API keys on your server. Anyone who has one can read your recipients and send as you.

<details>
<summary><strong>Why can I only send in-app messages?</strong></summary>

New accounts start with a daily limit of 0 for email, SMS and push, which prevents spam. Ask the person who runs the server to raise it. `GET /v1/usage` shows your limit and how much you have used today.

</details>

<details>
<summary><strong>How do my users see in-app messages?</strong></summary>

Your server fetches them with `GET /v1/messages?recipient=customer-42&type=in-app&read=false`, and your app shows them. When someone opens one, call `PATCH /v1/messages/:id/read`.

</details>

<details>
<summary><strong>What happens if delivery fails?</strong></summary>

Temporary failures are retried after 5 seconds, 30 seconds and 3 minutes. After that, or if the provider rejects the message, its status becomes `failed` and `error` says why.

</details>

<details>
<summary><strong>All API endpoints</strong></summary>

| Endpoint | Purpose |
| --- | --- |
| `PUT /v1/recipients/:id` | Create or replace a recipient |
| `GET /v1/recipients` | List and search recipients |
| `GET /v1/recipients/:id` | Get one recipient |
| `DELETE /v1/recipients/:id` | Delete a recipient and their messages |
| `POST /v1/messages` | Send a message |
| `GET /v1/messages` | List and filter messages |
| `GET /v1/messages/:id` | Get a message and its status |
| `PATCH /v1/messages/:id/read` | Mark a message read |
| `GET /v1/usage` | See today's usage and limit |

Account, inbox and admin endpoints are in the reference at `/reference`.

</details>

## Run it locally

You need Node 24, pnpm 12.30.1 and Docker.

```sh
pnpm install --frozen-lockfile
cp -n .env.example .env
# In .env, set DB_PASSWORD to the POSTGRES_PASSWORD value from compose.yaml.
docker compose up -d --wait
pnpm build
pnpm migrate
pnpm dev
```

Then open:

| Address | What it is |
| --- | --- |
| http://localhost:3000 | Homepage |
| http://localhost:3000/docs/ | Guide with copyable examples |
| http://localhost:3000/reference | API reference where you can try requests |
| http://localhost:3000/openapi.json | OpenAPI file for Postman or client generators |
| http://localhost:28025 | Mailpit, which catches local email |
| http://localhost:25674 | RabbitMQ management, with the local guest account |

<details>
<summary><strong>Something not working?</strong></summary>

| Problem | Try this |
| --- | --- |
| `password authentication failed` | Set `DB_PASSWORD` in `.env` to the value from `compose.yaml` |
| `relation "..." does not exist` | Run `pnpm build`, then `pnpm migrate` |
| Signed out after every restart | Set `JWT_SECRET` in `.env` |
| `/health/ready` reports `no workers` | Start the worker with `pnpm start:worker`, or use `pnpm dev` |

</details>

## Host it for others

### Deploy to a VPS

The production stack runs the API, worker, PostgreSQL, Redis and RabbitMQ behind Caddy, which gets an HTTPS certificate automatically.

1. Point your domain's DNS at the server, and open ports 80 and 443.
2. Install Docker with the Compose plugin, then clone this repository.
3. Create the settings file, then set `DOMAIN` and the three secrets in it. Generate each secret with `openssl rand -hex 32`.

   ```sh
   cp -n .env.production.example .env
   chmod 600 .env
   ```

4. Start everything. Migrations run first.

   ```sh
   docker compose -f compose.prod.yaml up -d --build
   ```

5. Check `https://your-domain/health/ready`. It should report `ready` and one worker.

To update, run `git pull` and repeat step 4. To see logs, run `docker compose -f compose.prod.yaml logs -f api worker`.

Back up the database regularly and copy the file off the server:

```sh
docker compose -f compose.prod.yaml exec -T postgres pg_dump -U postgres notix > notix-backup.sql
```

The database and RabbitMQ passwords are only applied the first time the stack starts. Changing them in `.env` later will lock the app out.

### Make an admin

Admins can list accounts and send notifications to anyone. Registration only creates normal users, so grant the role in the database:

```sh
docker compose exec postgres psql -U postgres notix \
  -c "UPDATE \"user\" SET role = 'admin' WHERE email = 'you@example.com'"
```

On the VPS, use `docker compose -f compose.prod.yaml` instead of `docker compose`. Sign in again to get a token with the new role. If you remove the role later, existing tokens keep it until they expire.

### Approve developers

Anyone who can reach your server can register and send in-app messages. Email, SMS and push use your provider accounts, so they stay off until you set a daily limit for that developer:

```sh
# Find the account ID
curl "https://your-domain/admin/users?search=their@email.com" -H "Authorization: Bearer $TOKEN"

# Allow 100 messages a day. Use 0 to turn it off again.
curl -X PATCH https://your-domain/admin/users/2 -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"dailyLimit":100}'
```

`TOKEN` is the login token of an admin account.

### Settings

<details>
<summary><strong>Show the main settings</strong></summary>

[.env.example](.env.example) lists every setting for local development. These are the ones you are most likely to change:

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Signs access tokens. Production needs at least 32 characters. |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW` | Requests allowed per window, in seconds |
| `API_RATE_LIMIT_MAX` | Requests per window for each account using API keys |
| `TRUST_PROXY` | Number of reverse proxies in front of the API, so limits use the real client IP |
| `SMTP_URL`, `SMTP_FROM` | Email |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | SMS |
| `NTFY_URL`, `NTFY_TOKEN` | Push |
| `NOTIX_DESTINATIONS` | Contact details for account owners, by account ID, as JSON |

`NOTIX_DESTINATIONS` is only for messages to an account's own inbox owner. Developers using the API save their recipients instead.

```sh
NOTIX_DESTINATIONS='{"1":{"email":"you@example.com","sms":"+12025550100","push":"my-topic"}}'
```

Registration returns the account ID. Restart the API and worker after changing this value.

</details>

## Work on the code

Notix is built with NestJS, PostgreSQL, Redis and RabbitMQ.

```mermaid
flowchart LR
  app[Developer's app] -->|API key| api[Notix API]
  api --> db[(PostgreSQL)]
  api --> queue[RabbitMQ]
  queue --> worker[Worker]
  worker --> channels[Email, SMS, push]
  worker -->|delivered or failed| db
  worker -.->|retry| queue
```

`pnpm dev` runs the API and worker in one process. To run them separately, use `pnpm start:api` and `pnpm start:worker` after a build. Delivery is at least once, so a crash during delivery can cause a duplicate email, SMS or push message.

<details>
<summary><strong>Project structure</strong></summary>

```text
public/             Homepage and guide
src/
  main.ts           Starts the API, the worker or both
  app.setup.ts      Validation, static pages and API reference
  auth/             Registration, login, JWT and role guards
  user/             User accounts
  api-keys/         API keys and the guard that checks them
  recipients/       The people API customers send to
  messages/         Sending, delivery status and daily limits
  admin/            Admin endpoints
  notification/     Account inbox, live events, channels and health checks
  messaging/        RabbitMQ connection, publisher and consumer
  worker/           Hands queued work to the right service
  rate-limiter/     Request limits
  redis/            Redis connection
  common/           Shared paging and search helpers
  config/           Environment settings
  migrations/       Database schema
test/               Integration tests
```

</details>

### Test

```sh
pnpm check      # types, lint and unit tests
pnpm test:e2e   # integration tests, with the local Docker services running
```

The integration tests use a temporary database and queues, and need port 23177 free.

## Author

Made by [Pratyoos](https://github.com/pratyoos)
