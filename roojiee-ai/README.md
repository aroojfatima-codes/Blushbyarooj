# Roojiee AI

The chat assistant for Blush by Arooj. It links itself to a backend when it starts, turns every table into safe tools for the language model, and never shows one customer another customer's data.

Node.js, TypeScript, Express, Zod and Groq.

## Start it with the shop

You need Node.js 20.19 or newer, and the shop's `backend/.env` filled in.

1. Make a **new** key at [console.groq.com/keys](https://console.groq.com/keys), and delete any key that was ever pasted in a chat, an email or the code.
2. Copy `.env.example` to `.env` in this folder and put the key after `GROQ_API_KEY=`. The sign-in secret and the database address are read from `../backend/.env`.
3. In the main project folder, run `npm run install-all`, then `npm run dev`.

The terminal shows what was linked:

```
BackendLinker: linked on startup
  backend store-db is up
  backend store-api is up
  store-db:order [owned, limited by user + single tenant blush-by-arooj] -> list_orders, get_order
  store-db:product [public, limited by single tenant blush-by-arooj] -> list_products, get_product
  store-api:order [owned, limited by user + single tenant blush-by-arooj] -> cancel_order
  store-db:users not linked: left out by policy
```

Open http://localhost:3000 and press **Ask Roojiee AI**.

## Try it without the shop

The demo is two small shops in one SQL database, made to be attacked.

```bash
npm install
# in .env: PROFILE=demo and a long random JWT_SECRET
npm run seed
npm run link              # shows the entities and tools that were found
npm run token -- ayesha   # a sign-in token for a demo customer
npm run dev
```

With Docker and PostgreSQL, set `POSTGRES_PASSWORD`, `JWT_SECRET` (32 characters or more) and `GROQ_API_KEY` in `.env`:

```bash
docker compose up --build -d
docker compose run --rm roojiee node dist/scripts/seed.js
```

## How the automatic link works

```mermaid
flowchart TD
  A[Service starts, or the 60 second check runs] --> B[BackendLinker.link]
  B --> C1[SQL: tables, columns, keys, indexes]
  B --> C2[MongoDB: Mongoose models or documents]
  B --> C3[REST: OpenAPI document]
  B --> C4[GraphQL: introspection]
  B --> C5[Prisma or Sequelize models]
  C1 & C2 & C3 & C4 & C5 --> D[EntityRegistry: fields, relations, owner, tenant]
  D -->|no tenant or owner can be found| E[Not linked, and the reason is logged]
  D --> F[One Zod-checked tool per operation]
  F --> G{Same fingerprint as before?}
  G -->|yes| H[Keep the tools]
  G -->|no| I[Log the differences and swap all tools in one step]
```

What happens to one message:

```mermaid
flowchart LR
  U[Message] --> S[Verified JWT: who, tenant, role] --> R[Intent router: only tools this role may use] --> L[Groq]
  L -->|tool call| Z[authorize] --> V[Zod check] --> Q["Query with WHERE owner AND tenant"] --> O[Object check on the loaded record] --> T[(Audit log)] --> W{Changes something?}
  W -->|no| L
  W -->|yes| P[The person presses Confirm, and every check runs again]
```

The model only suggests tool calls. It never decides what is allowed.

## Roles and permissions

`own` means the person's own records. `any` means every record in the person's own shop, never in another one. Anything not listed is denied. Edit `src/rbac/permissions.ts` to change it.

| Permission | admin | manager | user | guest |
|---|---|---|---|---|
| product: read | any | any | any | any |
| product: create, update | any | any | no | no |
| product: delete | any | no | no | no |
| category: read | any | any | any | any |
| order: read, update | any | any | own | no |
| order: cancel | any | any | own | no |
| order: create, delete | any | no | own | no |
| order_item: read | any | any | own | no |
| user: read | any | own | own | no |
| audit log and link status | any | no | no | no |
| anything else | any | no | no | no |

A permission works only if the linked backend offers that tool. For the shop, the database is read-only and the only change is `cancel_order`. The shop has no manager role: its accounts are admins or customers.

## How IDOR is prevented

| Rule | Where |
|---|---|
| The user, tenant and role come only from a verified token | `src/auth/session.ts` |
| A query cannot be written without an ownership filter: adapters need a `Scope`, and only one file can create it | `src/rbac/scope.ts` |
| `WHERE owner = session user AND tenant = session tenant` is on every read, update and delete. Admins keep the tenant part | `src/linker/adapters/` |
| The loaded record is checked again before it is returned or changed | `recordInScope`, `src/chat/executor.ts` |
| IDs must match the column's exact type. Values are always bound parameters | `src/linker/toolFactory.ts` |
| A forged `owner_id` or `tenant_id` is ignored and recorded | `src/chat/executor.ts` |
| "Not yours" and "does not exist" give the same 404 | `src/http/errors.ts` |
| A write cannot point at another person's record | `references`, `src/chat/executor.ts` |
| People can change only the fields listed for their role | `writable` in the profile |
| Every decision is saved in an append-only, hash-chained log. If it cannot be saved, the action is refused | `src/audit/AuditLog.ts` |

REST and GraphQL services have no WHERE clause. There the caller's own token is passed on, and each record is loaded and checked first.

**Evidence:** [docs/TEST_EVIDENCE.md](docs/TEST_EVIDENCE.md) has the live requests, the audit rows and every test. Make it again with `npm run evidence`.

```bash
npm test               # everything, including a real PostgreSQL engine that needs no installation
npm run test:idor      # only IDOR-01 to IDOR-06 and the related attacks
npm run audit:verify   # checks that nobody edited the audit log
```

Not covered by the automatic tests: MySQL has not been run at all, the Docker image has not been built, Prisma is tested with a stand-in client, and the MongoDB test needs your own server: `MONGO_TEST_URL=mongodb://127.0.0.1:27017/roojiee_test npm test`. That test empties the `orders` collection of the database you name.

## Add a new backend

1. Open your profile in `src/profiles/` and add an entry to `backends`:

```ts
{ name: 'billing', adapter: new KnexAdapter(connect(process.env.BILLING_URL!)), policy: {} }
```

| Backend | Adapter |
|---|---|
| PostgreSQL, MySQL, SQLite | `new KnexAdapter(connect(url))` |
| MongoDB | `new MongoAdapter(url, modelsFolder?)` |
| REST with OpenAPI 3 | `new RestAdapter({ baseUrl, spec: '/openapi.json', unwrap: 'data' })` |
| GraphQL | `new GraphqlAdapter(url)` |
| Prisma | `new PrismaAdapter(prisma)` |
| Sequelize | `new SequelizeAdapter(sequelize)` |

2. Run `npm run link` and read the table. A column such as `owner_id`, `user_id` or `customer_id`, or a foreign key to the users table, is found as the owner. `tenant_id` and `org_id` are found as the tenant.
3. Correct what it could not know with a policy: `public`, `owner`, `tenant`, `hide`, `expose`, `writable`, `only`, `skip`, or `singleTenant` for a backend with one tenant.
4. Give roles access in `src/rbac/permissions.ts`. Until then only admins can use the new tools.
5. Add an attack test. `attack()` in `tests/adapters.test.ts` runs the same cases against any adapter.

For any other kind of service, implement `BackendAdapter` from `src/linker/types.ts`.

## Settings

| Name | Default | What it does |
|---|---|---|
| `GROQ_API_KEY` | empty | Your Groq key. Without it the chat answers that it is not set up |
| `GROQ_MODELS` | `llama-3.3-70b-versatile`, then `openai/gpt-oss-120b`, then `openai/gpt-oss-20b` | Tried in order. See below |
| `PROFILE` | `demo` (`store` in `.env.example`) | Which business to run |
| `JWT_SECRET` | from `../backend/.env` with `store` | Must be the secret that signs the shop's sign-in |
| `JWT_ALGORITHM`, `JWT_ISSUER`, `JWT_AUDIENCE` | `HS256`, empty, empty | Extra checks on the token |
| `SERVICE_DATABASE_URL` | a SQLite file in `data/` | Audit log, chats and waiting actions |
| `MONGODB_URI`, `MONGO_MODELS_DIR`, `STORE_API_URL` | the shop on this computer | The `store` backends |
| `DATABASE_URL` | a SQLite file in `data/` | The `demo` backend |
| `CORS_ORIGINS` | `http://localhost:3000` | Websites that may use the chat |
| `TRUST_PROXY` | `0` | Number of proxies in front. Set `1` on most hosts, or all guests share one rate limit |
| `LINK_INTERVAL_MS` | `60000` | How often to look for schema changes |
| `RATE_LIMIT_PER_MINUTE`, `CHAT_LIMIT_PER_MINUTE` | `120`, `15` | Requests per address, chat messages per person |
| `CONFIRM_WRITES` | `true` | Ask before anything is changed |
| `PORT`, `LOG_LEVEL`, `NODE_ENV` | `5050`, `info`, `development` | |

**About the model.** Groq ended `llama-3.3-70b-versatile` for free and developer accounts on 16 August 2026 and names `openai/gpt-oss-120b` as a replacement ([Groq's list](https://console.groq.com/docs/deprecations)). The service notices this by itself and uses the next model in the list. To skip the first try, remove the old name.

## Web addresses

| Address | For |
|---|---|
| `POST /v1/session` | A guest pass |
| `POST /v1/chat` | `{ message, conversationId? }` |
| `POST /v1/actions/:id/confirm`, `/decline` | Answer a prepared change |
| `GET`, `DELETE /v1/conversations/:id` | Read or delete a chat |
| `GET /v1/tools`, `POST /v1/tools/:name` | The tools this person may use |
| `GET`, `POST /v1/admin/link` | Link status, or link again now (admins) |
| `GET /v1/admin/audit` | The last 100 decisions in this shop (admins) |
| `GET /health`, `/health/ready` | For your host |

## Before going live

- Set `NODE_ENV=production`, your real `CORS_ORIGINS`, `TRUST_PROXY`, and `REACT_APP_AI_URL` in the website.
- Use PostgreSQL for `SERVICE_DATABASE_URL`, and give the service a database account that cannot drop triggers. SQLite files disappear on hosts without a permanent disk.
- Rate limits are counted in memory. With more than one copy of the service, give `express-rate-limit` a shared store such as Redis.
- Prompt-injection filters catch common tricks, not all of them. The permissions above are what protects the data.
- Messages are sent to Groq. Customer names, phone numbers, addresses and payment details from orders are not, but people can still type them. Chats are deleted after 30 days.
