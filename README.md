# iPhone Shortcut Expense Tracker API

A mobile-first Node.js API for turning typed or dictated expense descriptions into structured records, confirming them in an iPhone Shortcut, and storing confirmed expenses in Notion.

Typed and dictated descriptions are parsed with OpenAI Structured Outputs when `OPENAI_API_KEY` is configured. The structured result is validated by the API before it is returned. If AI parsing is disabled, no key is configured, or the provider is temporarily unavailable, the API falls back to its conservative rule-based parser. Receipt extraction remains a validated `501 Not Implemented` endpoint ready for a later image service.

## How the confirmation flow works

1. The Shortcut sends text or dictated text to `POST /api/expenses/parse`.
2. The API returns a draft with `requiresConfirmation: true` and does not write to Notion.
3. The Shortcut displays the fields and lets the user confirm or edit them.
4. The Shortcut sends the final draft with `confirmed: true` to `POST /api/expenses`.
5. The API writes the expense to Notion and returns its generated UUID and timestamps.

`POST /api/expenses/quick-add` combines parsing and saving, but still requires `confirmed: true`. Use it only after the Shortcut has already shown its own confirmation prompt.

## Project structure

```text
src/
  config/        Environment and Notion property names
  controllers/   Request orchestration and response envelopes
  middleware/    API-key auth, Zod validation, 404/error handling
  routes/        Express endpoint definitions
  schemas/       Request body, parameter, and query validation
  services/      AI/rule parsers, summary logic, Notion repository
  types/         Expense and repository types
  utils/         Shared API errors and async routing
tests/           API tests using an in-memory repository
```

## Local setup

Requirements: Node.js 20 or newer, a Notion integration/database, and optionally an OpenAI API key for AI extraction.

```bash
npm install
cp .env.example .env
npm run dev
```

The server defaults to `http://localhost:3000`. Check it with:

```bash
curl http://localhost:3000/health
```

All `/api/*` endpoints require `X-API-Key`; `/health` is public for Railway health checks.

## Environment variables

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| `NODE_ENV` | No | `development` | Runtime mode |
| `PORT` | No | `3000` | HTTP port; Railway supplies this |
| `API_KEY` | Yes | — | Secret shared only with the iPhone Shortcut; minimum 16 characters |
| `NOTION_TOKEN` | Yes | — | Internal Notion integration token |
| `NOTION_DATA_SOURCE_ID` | Yes | — | Expense database's data source ID |
| `DEFAULT_CURRENCY` | No | `SGD` | Currency used when input has no currency |
| `DEFAULT_TIMEZONE` | No | `Asia/Singapore` | Time zone used for default/today/yesterday dates |
| `AI_PARSING_ENABLED` | No | `true` | Use AI parsing when an OpenAI key is available |
| `OPENAI_API_KEY` | No | — | Server-side OpenAI API key; without it, rule parsing is used |
| `OPENAI_MODEL` | No | `gpt-5.6-luna` | OpenAI model used for structured extraction |

Never put `NOTION_TOKEN`, `OPENAI_API_KEY`, or the server `.env` file in the Shortcut. The Shortcut receives only the API URL and its dedicated `API_KEY`.

Generate an API key with a password manager or, for example, `openssl rand -hex 32`.

To enable AI parsing, create an API key in the [OpenAI API key settings](https://platform.openai.com/api-keys), add API billing/credits to that OpenAI project, and put the key only in your local `.env` or Railway variables:

```dotenv
AI_PARSING_ENABLED=true
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-5.6-luna
```

Restart the API after changing `.env`. Setting `AI_PARSING_ENABLED=false` forces local rule parsing without making OpenAI requests.

## Notion database setup

Create a full-page Notion database with these exact property names and types:

| Property | Notion type |
|---|---|
| `Description` | Title |
| `ID` | Text |
| `Amount` | Number |
| `Currency` | Select |
| `Merchant` | Text |
| `Category` | Select |
| `Expense Date` | Date |
| `Payment Method` | Text |
| `Notes` | Text |
| `Input Type` | Select |
| `Created At` | Date |
| `Updated At` | Date |

Add the category options listed below. Add `text`, `voice`, and `receipt` to `Input Type`; add `SGD` and any other desired currencies to `Currency`.

Categories: `Food & Drinks`, `Transport`, `Shopping`, `Groceries`, `Bills`, `Entertainment`, `Travel`, `Health`, `Education`, `Subscriptions`, and `Other`.

Create an internal integration at Notion's integrations page, copy its token into `NOTION_TOKEN`, and use the database's **Connections** menu to grant that integration access. In the database settings, open **Manage data sources**, choose the expense data source, and use **Copy data source ID** for `NOTION_DATA_SOURCE_ID`. A database URL contains the database container ID, which is not interchangeable with this data source ID in the current API.

## API response format

Successful responses always contain `success: true` and a named result such as `expense`, `expenses`, or `summary`. Errors have one format:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "amount", "message": "Number must be greater than 0" }]
  }
}
```

## API examples

Set shell variables to shorten the examples:

```bash
export EXPENSE_API_URL=http://localhost:3000
export EXPENSE_API_KEY=replace-with-your-api-key
```

### Parse text or voice (does not save)

```bash
curl -X POST "$EXPENSE_API_URL/api/expenses/parse" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $EXPENSE_API_KEY" \
  -d '{
    "input": "Lunch at Toast Box, $7.80 using my DBS card",
    "inputType": "voice",
    "timezone": "Asia/Singapore"
  }'
```

```json
{
  "success": true,
  "requiresConfirmation": true,
  "expense": {
    "amount": 7.8,
    "currency": "SGD",
    "merchant": "Toast Box",
    "description": "Lunch",
    "category": "Food & Drinks",
    "expenseDate": "2026-07-18",
    "paymentMethod": "DBS Card",
    "inputType": "voice"
  }
}
```

With AI enabled, natural phrases such as `Grab to work this morning, twelve dollars on Apple Pay` and `Netflix renewal 19.98` can be interpreted and assigned to an allowed category. Inputs work best when they include the purchase, amount, and optionally the merchant, date, currency, and payment method in one short sentence. For example:

```text
Lunch at Toast Box, $7.80 using my DBS card
Yesterday Grab ride to work, SGD 14.20 paid with Apple Pay
Bought groceries at FairPrice for $43.65 on 16 July
Netflix monthly subscription, $19.98
```

When no date or currency is supplied, the configured time-zone date and currency are used. Inputs without an amount return `AMOUNT_NOT_FOUND` with HTTP 422 so the Shortcut can ask the user to edit the phrase. AI output never bypasses confirmation or API validation.

### Save a confirmed expense

```bash
curl -X POST "$EXPENSE_API_URL/api/expenses" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $EXPENSE_API_KEY" \
  -d '{
    "confirmed": true,
    "expense": {
      "amount": 7.8,
      "currency": "SGD",
      "merchant": "Toast Box",
      "description": "Lunch",
      "category": "Food & Drinks",
      "expenseDate": "2026-07-18",
      "paymentMethod": "DBS Card",
      "inputType": "voice"
    }
  }'
```

### Quick-add after the Shortcut has confirmed

```bash
curl -X POST "$EXPENSE_API_URL/api/expenses/quick-add" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $EXPENSE_API_KEY" \
  -d '{
    "confirmed": true,
    "input": "Coffee at Tiong Hoe S$5.50 with cash",
    "inputType": "text"
  }'
```

### List, fetch, update, and delete

```bash
curl -H "X-API-Key: $EXPENSE_API_KEY" \
  "$EXPENSE_API_URL/api/expenses?pageSize=25&category=Food%20%26%20Drinks&dateFrom=2026-07-01&dateTo=2026-07-31"

curl -H "X-API-Key: $EXPENSE_API_KEY" \
  "$EXPENSE_API_URL/api/expenses/EXPENSE_UUID"

curl -X PATCH "$EXPENSE_API_URL/api/expenses/EXPENSE_UUID" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $EXPENSE_API_KEY" \
  -d '{"category":"Groceries","notes":"Corrected in Shortcut"}'

curl -X DELETE -H "X-API-Key: $EXPENSE_API_KEY" \
  "$EXPENSE_API_URL/api/expenses/EXPENSE_UUID"
```

List pagination returns `pagination.nextCursor`; pass it back as `cursor`. Deleting archives the Notion page rather than permanently destroying it.

### Summary

```bash
curl -H "X-API-Key: $EXPENSE_API_KEY" \
  "$EXPENSE_API_URL/api/summary?dateFrom=2026-07-01&dateTo=2026-07-31"
```

Totals are separated by currency rather than converting unlike currencies.

### Receipt placeholder

`POST /api/receipts/parse` validates `image` plus a JPEG, PNG, or HEIC `mimeType`, then returns HTTP 501 with code `RECEIPT_PARSING_NOT_IMPLEMENTED`. The route/controller boundary is ready for an OCR or multimodal service without changing expense persistence.

## iPhone Shortcut configuration

Create a Shortcut with this flow:

1. Use **Choose from Menu** with `Type Expense` and `Dictate Expense`.
2. For typed input use **Ask for Input**; for voice use **Dictate Text**.
3. Build a Dictionary containing `input`, `inputType` (`text` or `voice`), and `timezone` (`Asia/Singapore`).
4. Use **Get Contents of URL**:
   - URL: `https://YOUR-RAILWAY-DOMAIN/api/expenses/parse`
   - Method: `POST`
   - Request Body: `JSON` using the Dictionary
   - Header `Content-Type`: `application/json`
   - Header `X-API-Key`: your API key
5. Read `expense` from the returned Dictionary and show its fields with **Choose from Menu** (`Confirm`, `Edit`, `Cancel`).
6. On `Edit`, use **Ask for Input** for fields you want to change and update the expense Dictionary.
7. On `Confirm`, create `{ "confirmed": true, "expense": expenseDictionary }` and POST it with the same headers to `/api/expenses`.
8. Show `Saved` only when the response's `success` value is true. Otherwise show `error.message`.

Keep the API key in one Shortcut text action or imported configuration value so it can be rotated easily. Do not share the Shortcut publicly while it contains the key.

## Railway deployment

The included `railway.json` sets `npm run build`, `npm start`, and the `/health` deployment health check.

### Deploy from GitHub

1. Push this project to a private GitHub repository.
2. In Railway choose **New Project → Deploy from GitHub repo** and select it.
3. Add all required environment variables in the Railway service's **Variables** tab. Add `OPENAI_API_KEY` there to enable AI parsing. Railway supplies `PORT`; do not hard-code it.
4. Generate a public domain under **Settings → Networking**.
5. Test `/health`, then test `/api/expenses/parse` with the Railway URL and `X-API-Key` before configuring the Shortcut.

### Deploy directly from this folder

After installing and authenticating the Railway CLI:

```bash
railway login
railway init --name mobile-shortcut-expense-tracker
railway add --service expense-api
railway up --service expense-api
```

Add secrets with the Railway dashboard's **Variables** tab rather than placing `.env` in the deployment. Generate a public URL from **Settings → Networking** after the first successful deployment.

The included `engines.node` setting requests Node.js 20 or newer.

## Development checks

```bash
npm run typecheck
npm test
npm run build
```

Tests use an in-memory repository and a mocked AI client, so they do not mutate Notion, call OpenAI, spend credits, or need network access.

## Endpoint reference

| Method | Path | Behavior |
|---|---|---|
| `GET` | `/health` | Public process health check |
| `POST` | `/api/expenses/parse` | Parse text/voice; never saves |
| `POST` | `/api/expenses` | Save a validated, confirmed draft |
| `POST` | `/api/expenses/quick-add` | Parse and save after explicit confirmation |
| `POST` | `/api/receipts/parse` | Validated receipt placeholder (501) |
| `GET` | `/api/expenses` | Filtered, cursor-paginated list |
| `GET` | `/api/expenses/:id` | Fetch by expense UUID |
| `PATCH` | `/api/expenses/:id` | Update supplied fields |
| `DELETE` | `/api/expenses/:id` | Archive in Notion |
| `GET` | `/api/summary` | Count and totals by category/currency |
