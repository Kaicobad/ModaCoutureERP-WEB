# Frontend integration: local base URLs

Use the gateway as the frontend's local API entry point. User Service, Sampling Service, and the gateway must all be running using their Development HTTP profiles (see **Local startup** below).

| Service | Local gateway base URL | Example |
| --- | --- | --- |
| User Service | `http://localhost:5000/users` | `POST http://localhost:5000/users/api/Auth/login` |
| Sampling Service | `http://localhost:5000/sampling` | `GET http://localhost:5000/sampling/api/sampling/samples` |

Endpoint paths in this document are relative to the relevant service. Append the documented path to its gateway base URL; do not omit the `/users` or `/sampling` prefix or add it twice. Log in through User Service, then send its `accessToken` as `Authorization: Bearer <access-token>` on protected calls to either service. Sampling checks current roles with User Service.

The gateway routes above use HTTP for local development only. Production URLs and HTTPS configuration depend on deployment; configure the frontend with the deployed gateway URL rather than hard-coding localhost. See **Swagger UI** below for interactive testing.

# User Service API

## Base URL and conventions

For direct local development access, the User Service HTTP launch profile uses `http://localhost:5126`; its HTTPS profile uses `https://localhost:7087`. These direct service URLs do not use the `/users` gateway prefix. The frontend should normally use the gateway URL above.

Send request bodies as JSON with `Content-Type: application/json`. JSON examples below use the default camel-case property names. Replace example IDs, email addresses, passwords, and tokens with real values.

## Authentication and authorization

Log in with `POST /api/Auth/login` to obtain an access token. Send it on protected requests:

```http
Authorization: Bearer <accessToken>
```

- **Public** endpoints do not require a token.
- **Authenticated** endpoints require a valid token.
- **Administrator** endpoints require a valid token containing either the `ADMIN` or `SUPER ADMIN` role.

The API includes a user's roles in their access token when it is issued. Refresh or sign in again after a role change to receive updated roles; an already issued access token keeps its old roles until it expires. Access token lifetime is configured by `Jwt:AccessTokenMinutes` (30 minutes by default). Refresh tokens expire after `Jwt:RefreshTokenDays` (7 days by default; allowed range 1–365) and are rotated on every successful refresh.

Apply the `AddRefreshTokens` database migration before deploying this version, using the intended database configuration:

```powershell
dotnet ef database update --project modacouture.userService\modacouture.userService.csproj
```

Clients with access tokens issued before this change must sign in again to obtain a refresh token. Store refresh tokens securely, send them only over HTTPS, and never put them in URLs or logs. The service does not automatically delete expired refresh-token records; arrange database maintenance to remove expired records as needed.

Protected endpoints return `401 Unauthorized` for a missing, invalid, or expired token, and `403 Forbidden` when an authenticated user lacks the required role. Authentication challenges return JSON such as:

```json
{
  "error": "Authorization failed",
  "message": "Missing token"
}
```

Input validation can return `400 Bad Request` as an ASP.NET Core validation problem object. Service errors generally return `{ "error": "..." }`. Unexpected failures may return `500 Internal Server Error`.

## Endpoints

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/Auth/login` | Public | Sign in and receive access and refresh tokens. |
| POST | `/api/Auth/register` | Administrator | Create a user and receive tokens for the new user. |
| POST | `/api/Auth/refresh` | Public | Exchange a valid refresh token for a new token pair. |
| POST | `/api/Auth/revoke` | Public | Revoke a refresh token. |
| GET | `/api/Auth/GetUsers` | Authenticated | Get the current user's details. |
| GET | `/api/Auth/context` | Authenticated | Get the current user's details and current roles. |
| GET | `/api/Auth/users-with-roles` | Administrator | Search and paginate users and their roles. |
| GET | `/api/Role/all` | Administrator | List roles. |
| POST | `/api/Role/create` | Administrator | Create a role. |
| POST | `/api/Role/assign` | Administrator | Assign a role to a user. |
| POST | `/api/Role/remove` | Administrator | Remove a role from a user. |
| GET | `/api/Role/user/{userId}` | Administrator | List roles assigned to a user. |
| POST | `/api/Role/assign-multiple` | Administrator | Assign multiple roles to a user. |
| POST | `/api/Role/set-roles` | Administrator | Replace a user's roles. |
| GET | `/WeatherForecast` | Public | Return sample weather forecasts. |

## Authentication

### Sign in

`POST /api/Auth/login` — Public

```json
{
  "email": "user@example.com",
  "password": "<password>"
}
```

Both fields are required; `email` must be a valid email address. On success, returns `200 OK`:

```json
{
  "accessToken": "<jwt>",
  "expiresAtUtc": "2026-01-01T12:30:00Z",
  "refreshToken": "<refresh-token>",
  "refreshTokenExpiresAtUtc": "2026-01-08T12:00:00Z"
}
```

Invalid credentials return `401 Unauthorized`. Invalid request fields return `400 Bad Request`.

### Register a user

`POST /api/Auth/register` — Administrator

```json
{
  "email": "new.user@example.com",
  "fullName": "New User",
  "password": "<password>"
}
```

All fields are required; `email` must be valid and unique. Passwords must contain at least eight characters, including an uppercase letter, a lowercase letter, a digit, and a non-alphanumeric character.

Returns `200 OK` with the same token response shape as login. These tokens belong to the newly created user, not the administrator. Registration does not assign a role; an administrator can assign one separately. Validation or registration failures return `400 Bad Request`.

### Refresh tokens

`POST /api/Auth/refresh` — Public

```json
{ "refreshToken": "<refresh-token>" }
```

No access token is required. A successful `200 OK` returns the same token response as login. Replace both stored tokens with the new pair: the submitted refresh token is single-use and cannot be reused. Each replacement refresh token gets a new lifetime. Avoid simultaneous refresh requests for the same token; at most one can succeed. If the response is lost after rotation, sign in again.

Invalid, expired, revoked, already used, or security-stamp-invalidated refresh tokens return `401 Unauthorized`. Locked-out users and users not permitted to sign in also cannot refresh. A missing or overlong refresh token returns `400 Bad Request`.

### Revoke a refresh token

`POST /api/Auth/revoke` — Public

```json
{ "refreshToken": "<refresh-token>" }
```

Returns `204 No Content` whether or not the supplied token was active. Revoke the current refresh token when signing out and discard both tokens on the client. This does not revoke the access token, which remains valid until expiry, and does not revoke other sessions or a replacement token previously obtained by rotation. Missing or overlong input returns `400 Bad Request`.

### Get current user

`GET /api/Auth/GetUsers` — Authenticated

Despite its name, this endpoint returns the current user, not a list. A successful response is `200 OK`:

```json
{
  "id": "<user-id>",
  "userName": "user@example.com",
  "email": "user@example.com",
  "fullName": "Example User"
}
```

Returns `401 Unauthorized` if the token's user cannot be found.

### Get current authorization context

`GET /api/Auth/context` — Authenticated

Returns `{ "id": "<user-id>", "fullName": "Example User", "email": "user@example.com", "roles": ["ADMIN"] }`. Roles are read from User Service at request time, not copied from the token. Deleted, locked-out, or otherwise non-sign-in-capable users receive `401`. The response is not cacheable.

### List users with roles

`GET /api/Auth/users-with-roles` — Administrator

| Query parameter | Default | Description |
| --- | --- | --- |
| `pageNumber` | `1` | One-based page number; must be a positive integer. |
| `pageSize` | `25` | Number of users per page, from 1 to 100. |
| `search` | none | Optional case-insensitive substring to match against username or email, up to 256 characters. Leading and trailing whitespace is ignored; whitespace-only means no filter. |

Example: `GET /api/Auth/users-with-roles?pageNumber=1&pageSize=25&search=example`

Returns `200 OK` with a page ordered by user ID and the total number of matching users and pages. This endpoint now returns an object rather than the previous unpaged array; clients must read `items`. Users without roles have an empty `roles` array; `userName` and `email` can be `null`.

```json
{
  "items": [
    {
      "id": "<user-id>",
      "userName": "user@example.com",
      "email": "user@example.com",
      "fullName": "Example User",
      "roles": ["EXECUTIVE"]
    }
  ],
  "pageNumber": 1,
  "pageSize": 25,
  "totalCount": 1,
  "totalPages": 1
}
```

For no matches, `items` is empty and `totalCount` and `totalPages` are zero. A page beyond the last page also has empty `items`, while retaining the actual counts. Invalid parameters return `400 Bad Request`. As users are added or removed between requests, page contents and counts can change. Substring searches may require a database scan.

## Role management

All role endpoints require the `ADMIN` or `SUPER ADMIN` role. Role names already in the database include `ADMIN`, `SUPER ADMIN`, `EXECUTIVE`, and `TRAINEE-EXECUTIVE`.

### List roles

`GET /api/Role/all` — Administrator

Returns `200 OK` with an array:

```json
[
  { "id": "<role-id>", "name": "EXECUTIVE" }
]
```

A retrieval failure returns `500 Internal Server Error` with `error` and `details` fields.

### Create a role

`POST /api/Role/create` — Administrator

```json
{ "roleName": "MANAGER" }
```

`roleName` must be non-empty. A successful `200 OK` response is:

```json
{ "message": "Role 'MANAGER' created successfully." }
```

A missing, duplicate, or invalid role returns `400 Bad Request`.

### Assign a role

`POST /api/Role/assign` — Administrator

```json
{
  "userId": "<user-id>",
  "roleName": "EXECUTIVE"
}
```

Both fields must be non-empty. On success, returns `200 OK`:

```json
{ "message": "Role 'EXECUTIVE' assigned to user successfully." }
```

Returns `400 Bad Request` for invalid input, an already assigned role, or an assignment failure; `404 Not Found` if the user or role does not exist.

### Remove a role

`POST /api/Role/remove` — Administrator

```json
{
  "userId": "<user-id>",
  "roleName": "EXECUTIVE"
}
```

Both fields must be non-empty. On success, returns `200 OK`:

```json
{ "message": "Role 'EXECUTIVE' removed from user successfully." }
```

Returns `400 Bad Request` for invalid input, a role not assigned to the user, or a removal failure; `404 Not Found` if the user does not exist.

### Get a user's roles

`GET /api/Role/user/{userId}` — Administrator

Replace `{userId}` with the user's ID. On success, returns `200 OK`:

```json
{
  "userId": "<user-id>",
  "userName": "user@example.com",
  "email": "user@example.com",
  "roles": ["EXECUTIVE"]
}
```

Returns `404 Not Found` if the user does not exist.

### Assign multiple roles

`POST /api/Role/assign-multiple` — Administrator

```json
{
  "userId": "<user-id>",
  "roleNames": ["EXECUTIVE", "TRAINEE-EXECUTIVE"]
}
```

`userId` must be non-empty and `roleNames` must contain at least one entry. On `200 OK`, inspect both lists: individual assignments can fail even when the request succeeds.

```json
{
  "successfulRoles": ["EXECUTIVE"],
  "failedRoles": ["Role 'TRAINEE-EXECUTIVE' does not exist."],
  "message": "Assigned 1 role(s), failed to assign 1."
}
```

Returns `400 Bad Request` for invalid input and `404 Not Found` if the user does not exist. Missing roles, already assigned roles, and individual assignment errors are reported in `failedRoles`.

### Replace a user's roles

`POST /api/Role/set-roles` — Administrator

```json
{
  "userId": "<user-id>",
  "roleNames": ["EXECUTIVE"]
}
```

`userId` must be non-empty and `roleNames` must contain at least one entry. The service removes the user's existing roles before attempting to add the requested roles. **This operation is not atomic:** missing roles or assignment failures can leave the user with only some requested roles, or no roles. Always inspect the result.

A `200 OK` response has this shape:

```json
{
  "previousRoles": ["TRAINEE-EXECUTIVE"],
  "successfulRoles": ["EXECUTIVE"],
  "failedRoles": [],
  "message": "Set 1 role(s), failed to assign 0."
}
```

Returns `400 Bad Request` for invalid input or failure to remove existing roles, and `404 Not Found` if the user does not exist. Individual role failures are reported in `failedRoles` even with `200 OK`.

## Sample weather forecast

`GET /WeatherForecast` — Public

Returns `200 OK` with five randomly generated sample forecasts, one for each of the next five days. This is sample data, not a live forecast.

```json
[
  {
	"date": "2026-01-02",
	"temperatureC": 20,
	"temperatureF": 67,
	"summary": "Mild"
  }
]
```

# Sampling Service and gateway

Sampling provides buyer and master-data CRUD, styles and their colors/yarns, samples, image attachments, stage and buyer-decision history, bulk orders, a tracker, and audit logs. Pricing transaction and rate-card management APIs are not yet available.

## Local startup

User Service, Sampling Service, and the gateway are separate processes. In Visual Studio, right-click the solution, choose **Configure Startup Projects**, select **Multiple startup projects**, and set all three projects to **Start** using their HTTP profiles. Alternatively, run these commands in three separate terminals:

```powershell
dotnet run --project modacouture.userService --launch-profile http
dotnet run --project moacouture.samplingService --launch-profile http
dotnet run --project modacouture.gateway --launch-profile http
```

The development gateway listens at `http://localhost:5000`. It strips `/users` and forwards to User Service at `http://localhost:5126`, and strips `/sampling` and forwards to Sampling at `http://localhost:5104`. For example, sign in at `POST /users/api/Auth/login`, then call `GET /sampling/api/sampling/tracker` with the returned bearer token. Direct service ports also work. Local HTTP is only for development; use HTTPS and configure gateway routes and destinations for deployment. Configure `UserService:BaseUrl` in Sampling to the User Service HTTPS URL ending in `/` outside development. The gateway's route and destination settings currently exist only for Development and must be configured for other environments.

### Swagger UI

With all three projects running in Development, open `http://localhost:5000/swagger` and select **User Service v1** or **Sampling Service v1** from the document selector. Both documents list their respective APIs, and **Try it out** sends requests through the gateway. You can also use the direct service UIs at `http://localhost:5126/swagger` and `http://localhost:5104/swagger`.

To call protected endpoints, use the User Service login endpoint, copy `accessToken`, click **Authorize**, and paste the token without the `Bearer` prefix. Sampling checks current roles through User Service. `ADMIN` and `SUPER ADMIN` can read, create, update, and delete; `EXECUTIVES` can read and use explicitly permitted creation endpoints, but cannot update or delete. Create and assign the exact `EXECUTIVES` role in User Service before use. Swagger does not bypass authentication. These Swagger UIs and documents are enabled only in Development; all three projects must use their Development launch profiles for gateway Swagger to work.

Sampling uses `ConnectionStrings:Sampling`; its Development setting points to the local SQL Server database `ModaCoutureSampling` using Windows authentication. Set an appropriate connection string through configuration for other environments. Create or update the database with EF Core migrations:

```powershell
dotnet ef database update --project moacouture.samplingService\moacouture.samplingService.csproj --context SamplingDbContext -- --environment Development
```

The initial migration creates the schema, lookup data, views, procedures, checks, and audit triggers. Its embedded initial SQL resources are part of the migration and must not be edited after deployment. Future changes to database checks, triggers, views, and procedures require explicit migration operations; EF does not automatically infer these objects. Rolling back the initial migration deletes the sampling tables and their data.

The supplied SQL schema and trigger scripts under `moacouture.samplingService\Database` are reference scripts, not a second setup step. For a freshly migrated development database, optional example data can be loaded once with:

```powershell
sqlcmd -S . -E -C -I -b -f 65001 -i moacouture.samplingService\Database\sampling_example_data_sqlserver.sql
```

Example data uses fictional actor identifiers, not User Service accounts, and is suitable only for development. It is not idempotent; do not run it again on a populated database.

User Service is the sole source of accounts and roles; Sampling does not have a users table. Audit and assignment columns store User Service IDs, not user names. Sampling writes set `PSetUser` on the same SQL connection used for the transaction and clear it before the connection is returned. The existing read-only tracker performs no writes and therefore creates no audit entries.

## Sampling API conventions for frontend developers

All Sampling paths below are **service-relative**. For local gateway requests prepend `http://localhost:5000/sampling`; for example, `/api/sampling/samples` becomes `http://localhost:5000/sampling/api/sampling/samples`. Obtain an access token with `POST http://localhost:5000/users/api/Auth/login`, then send `Authorization: Bearer <access-token>` for every Sampling request. All Sampling APIs require the current User Service role `ADMIN`, `SUPER ADMIN`, or `EXECUTIVES`. Executives may call GET and the POST creation operations below; PUT and DELETE require an administrator. User Service is contacted on each request.

Except for image uploads, send JSON using `Content-Type: application/json`. IDs in examples are placeholders: first create or retrieve the referenced records. Optional request fields may be omitted or set to `null`; dates use `YYYY-MM-DD`. A PUT is a replacement of the editable request fields, not a partial update: send all values the frontend wants to keep. Fields such as IDs, audit data, sample stage, and style status are not editable through a generic PUT.

Most paged lists return a **bare JSON array**, not an object containing `items` or a total count. `page` defaults to 1, `pageSize` defaults to 25 and is limited to 1–100. Buyer, master, style, sample, bulk, and audit pages accept `page` 1–21474837; tracker accepts 1–2147483647. Buyer, master, style, sample, bulk and tracker lists are ordered by ID; audit is ordered by descending audit ID. Stage history, decisions, style colors/yarns and images are unpaged. A page beyond the available data returns `[]`.

Response casing differs by endpoint: buyer, tracker, audit, style material and image DTOs use camelCase (such as `id`, `createdBy`); master data, styles, samples, stage history, decisions and bulk orders return database-model dictionaries with PascalCase keys (such as `Id`, `CreatedBy`). These dictionary responses include scalar fields and audit values, not nested related objects; use IDs to look up master data. Sample responses below marked **abridged** show representative fields, not a complete object.

Typical status codes: `200` for reads and updates, `201` for creation, `204` for successful deletes, `400` for validation errors, `401` for a missing/invalid token, `403` for insufficient role, `404` for a missing resource, `409` for conflicts or blocked deletes, and `503` if User Service is unavailable. Validation errors generally have an ASP.NET validation problem `errors` object; workflow and database conflicts generally return `{ "error": "..." }`. A blocked delete can also return `{ "error": "...", "dependencies": ["Styles"] }`. Do not assume every error response has a JSON body.

### Suggested frontend workflow

1. Sign in through User Service and retain the returned access token securely. Send it on every Sampling request.
2. Load or create the required buyer, season, garment, gauge, color, yarn and other master records. Save their returned IDs.
3. Create a style using the buyer and relevant master IDs; optionally associate colors and yarns with that style.
4. Create a sample for the style and upload sample photos. Use the sample ID returned by the API in subsequent paths.
5. An administrator updates sample details and stages; users can view the tracker and stage history. Append buyer feedback as decisions.
6. Make any corrections before final approval. Once approved, create a bulk order from that sample.

The database also contains rate cards, gauge rates, garment costs, price quotes, quote lines, and non-photo attachment categories. CRUD endpoints for those records are **not implemented**; their presence as database tables does not make them available to the frontend. Sample stage history and buyer decisions are read/append-only as described below, not general update/delete CRUD.

## Buyers

All paths below are relative to Sampling Service; prepend `/sampling` when using the gateway. Administrators may call all operations; executives may list, retrieve, and create buyers.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/sampling/buyers?page=1&pageSize=25&search=example` | List buyers in ID order, optionally searching code, name, address, and country name; page is 1–21474837 and pageSize is 1–100. |
| GET | `/api/sampling/buyers/{id}` | Get one buyer. |
| POST | `/api/sampling/buyers` | Create a buyer; returns `201` and the buyer. |
| PUT | `/api/sampling/buyers/{id}` | Replace editable buyer fields; returns the buyer. |
| DELETE | `/api/sampling/buyers/{id}` | Delete an unreferenced buyer; returns `204`. |

POST and PUT use the same body; `code`, `name`, and `isActive` are required. `countryId` must refer to an existing country when supplied:

```json
{ "code": "BUYER1", "name": "Buyer name", "countryId": 1, "address": null, "notes": null, "isActive": true }
```

`code` is at most 30 characters, `name` 200, and `address` 500. `notes` is optional. Example `201` or GET response (GET list returns an array of these):

```json
{
  "id": 1, "code": "BUYER1", "name": "Buyer name", "countryId": 1, "countryName": "Example country",
  "address": null, "notes": null, "isActive": true,
  "createdAt": "2026-01-15T10:00:00", "createdBy": "<user-id>",
  "updatedAt": "2026-01-15T10:00:00", "updatedBy": null
}
```

Missing IDs return `404`. Invalid fields return `400`; duplicate codes, invalid references, and database rule violations return `409`. Deletion is blocked with `409` and a `dependencies` list when buyer contacts, colors, styles, or rate cards refer to the buyer; those records must first be removed or reassigned. Rate-card management APIs are not yet available.

## Master data

The following resource paths are relative to Sampling Service. Prefix them with `/sampling` at the gateway:

| Resource | Path |
| --- | --- |
| Countries | `/api/sampling/Countries` |
| Buyer contacts | `/api/sampling/BuyerContacts` |
| Seasons | `/api/sampling/Seasons` |
| Machine types and gauges | `/api/sampling/MachineTypes`, `/api/sampling/MachineGauges` |
| Garment types and colors | `/api/sampling/GarmentTypes`, `/api/sampling/Colors` |
| Currencies and price terms | `/api/sampling/Currencies`, `/api/sampling/PriceTerms` |
| Compositions and yarn counts | `/api/sampling/Compositions`, `/api/sampling/YarnCounts` |
| Stages and cost components | `/api/sampling/Stages`, `/api/sampling/CostComponents` |
| Yarn suppliers and yarns | `/api/sampling/YarnSuppliers`, `/api/sampling/Yarns` |

Each resource supports `GET` with `page` (1–21474837) and `pageSize` (1–100), `GET /{id}`, `POST`, `PUT /{id}`, and `DELETE /{id}`. Executives may read and create; administrators may perform all operations. Swagger lists each request schema and its required fields. POST returns `201` with the created record; PUT returns `200`; DELETE returns `204`. Master-data response property names use the database model's PascalCase (for example `Id` and `CreatedBy`).

Invalid requests return `400`, missing records return `404`, and duplicate values or invalid references return `409`. Deleting a referenced record returns `409` with a `dependencies` list of table names to remove or reassign first; no related records are cascaded by these APIs. Currency ID 1, price-term ID 1, the REQUESTED/APPROVED/REJECTED stages, and YARN/KNITTING/MAKEUP/MARGIN cost components are system records and cannot be changed or deleted.

### Master-data CRUD: exact operations

For **each** resource in the table above, replace `{resource}` with its path segment (for example `Colors`):

| Method | Service-relative path | Request and successful response |
| --- | --- | --- |
| GET | `/api/sampling/{resource}?page=1&pageSize=25&search=example` | No body; `200` with an array of records; optional search matches record text fields and related names. |
| GET | `/api/sampling/{resource}/{id}` | No body; `200` with one record. |
| POST | `/api/sampling/{resource}` | JSON body from the table below; `201` with the created record. |
| PUT | `/api/sampling/{resource}/{id}` | Same complete request shape as POST; `200` with the updated record. |
| DELETE | `/api/sampling/{resource}/{id}` | No body; `204` if unreferenced and not a protected system record. |

For example, `POST http://localhost:5000/sampling/api/sampling/Colors` uses the `Colors` body below. Responses contain the resource's scalar properties, ID and audit fields, plus a related display-name field wherever the relationship has one (for example, `BuyerName` alongside `BuyerId`). Search is case-insensitive, trims surrounding whitespace, ignores an empty value, and accepts up to 256 characters.

### Master-data request bodies

The following fields are the complete editable POST/PUT contract. Fields in **bold** are required; other fields are optional and nullable unless a default is noted. IDs must refer to existing records. String maximum lengths are in characters. Examples use placeholder IDs and values; use unique values where required by the database.

| Resource | Editable fields and constraints | Example JSON body |
| --- | --- | --- |
| Countries | **iso2**: exactly 2; **iso3**: exactly 3; **name**: max 100; phoneCode: max 10; **isActive**: boolean. | `{"iso2":"XY","iso3":"XYZ","name":"Example country","phoneCode":"+123","isActive":true}` |
| BuyerContacts | **buyerId**: positive buyer ID; **name**: max 150; designation: max 100; email: valid email, max 200; phone: max 50. | `{"buyerId":1,"name":"Buyer contact","designation":"Merchandiser","email":"contact@example.com","phone":null}` |
| Seasons | **code**: max 10; name: max 100; startDate, endDate: dates; end cannot precede start. | `{"code":"FW27","name":"Fall 2027","startDate":"2027-01-01","endDate":"2027-12-31"}` |
| MachineTypes | **code**: max 30; name: max 100. | `{"code":"MACHINE1","name":"Machine type"}` |
| MachineGauges | machineTypeId: positive machine type ID; **gaugeGg**: 0.1–999.9. | `{"machineTypeId":1,"gaugeGg":12}` |
| GarmentTypes | **name**: max 100. | `{"name":"Pullover"}` |
| Colors | buyerId: positive buyer ID, or null for a generic color; **code**: max 30; **name**: max 100. | `{"buyerId":1,"code":"RED","name":"Red"}` |
| Currencies | **code**: exactly 3; **name**: max 100; symbol: max 5. | `{"code":"CAD","name":"Canadian dollar","symbol":"$"}` |
| PriceTerms | **code**: max 10; **name**: max 100. | `{"code":"TERM1","name":"Example term"}` |
| Compositions | **name**: max 200. | `{"name":"100% cotton"}` |
| YarnCounts | **name**: max 50. | `{"name":"2/32"}` |
| Stages | **seq**: positive integer; **code**: max 30; **name**: max 100; **isTerminal**: boolean. | `{"seq":130,"code":"CUSTOM","name":"Custom stage","isTerminal":false}` |
| CostComponents | **code**: max 30; **name**: max 100; sortOrder: integer, defaults to 0. | `{"code":"PACKING","name":"Packing","sortOrder":10}` |
| YarnSuppliers | **name**: max 150; countryId: positive country ID; contact: max 300; **isActive**: boolean. | `{"name":"Supplier","countryId":1,"contact":"Contact details","isActive":true}` |
| Yarns | supplierId: positive supplier ID; **compositionId**: positive composition ID; yarnCountId: positive yarn count ID; pricePerLb: 0–99999999.99; **currencyId**: positive currency ID; priceDate: date. | `{"supplierId":1,"compositionId":1,"yarnCountId":1,"pricePerLb":2.5,"currencyId":1,"priceDate":"2026-01-15"}` |

## Styles and materials

Paths are relative to Sampling; prepend `/sampling` at the gateway. `GET /api/sampling/Styles`, `GET /api/sampling/Styles/{id}`, `POST /api/sampling/Styles`, `PUT /api/sampling/Styles/{id}`, and `DELETE /api/sampling/Styles/{id}` follow the master CRUD conventions. Example POST or PUT body:

```json
{ "buyerId": 1, "seasonId": 1, "styleNo": "STYLE-001", "description": "Pullover", "garmentTypeId": 1, "machineGaugeId": 1, "origin": "BUYER_SAMPLE" }
```

The complete editable style body has **buyerId** (positive buyer ID), seasonId (positive season ID), **styleNo** (max 50), gistSl (positive integer), description (max 300), genderGroup (`MENS`, `BOYS`, `WOMENS`, `GIRLS`, or `UNISEX`), garmentTypeId and machineGaugeId (positive IDs), knitTimeMin (0 or greater), weightG (0–9999999.9), **origin** (`BUYER_SAMPLE` or `PRESENTATION`), picturePath (max 500), and remarks. Fields not in bold are optional. `picturePath` is only a text field; use the sample image APIs below for managed image uploads.

An **abridged** `201` or GET response is `{ "Id": 1, "BuyerId": 1, "BuyerName": "Buyer name", "SeasonId": 1, "SeasonName": "Fall 2027", "StyleNo": "STYLE-001", "Origin": "BUYER_SAMPLE", "Status": "SAMPLING", "IsArchived": false, "CreatedBy": "<user-id>" }`. The `GET` list returns an array. Style status is set by the workflow, not by the request. Styles not in `SAMPLING` or marked archived cannot be edited; deletion reports dependencies rather than cascading them. Changing the buyer is blocked if the style has samples, colors, or price quotes.

### Style color and yarn associations

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/sampling/styles/{styleId}/colors` | List or add a color using `{ "colorId": 1 }`. |
| DELETE | `/api/sampling/styles/{styleId}/colors/{colorId}` | Remove a color association. |
| GET, POST | `/api/sampling/styles/{styleId}/yarns` | List or add yarns. |
| PUT, DELETE | `/api/sampling/styles/{styleId}/yarns/{position}` | Update or remove a yarn association. |

POST a color body `{ "colorId": 1 }`; a `201` response is `{ "styleId": 1, "colorId": 1 }`, while GET returns an array of these. To remove an association, use DELETE and expect `204`.

A yarn POST or PUT body is `{ "position": 1, "yarnId": 1, "pricePerLb": 2.5, "sharePct": 50 }`. `position` and `yarnId` are positive integers; `pricePerLb` is optional, 0–99999999.99; `sharePct` is optional, 0–100. The position in an update body must match its URL. POST returns `201`, PUT returns `200`, both with `{ "styleId": 1, "position": 1, "yarnId": 1, "pricePerLb": 2.5, "sharePct": 50 }`; GET returns an array and DELETE returns `204`. To change a position, remove and recreate the association. Shares may be incomplete but cannot exceed 100 in total. Colors must be generic or belong to the style buyer. Materials cannot be changed once the style is approved or archived. Executives may list and create; updates and deletes require an administrator.

## Samples, decisions, and bulk

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/sampling/samples` | List samples (including archived) or create one. |
| GET, PUT, DELETE | `/api/sampling/samples/{id}` | View, modify, or attempt to delete a sample. |
| PUT | `/api/sampling/samples/{id}/archive` | Archive an eligible sample while preserving its history. |
| PUT | `/api/sampling/samples/{id}/stage` | Change a stage with `{ "stageId": 2 }`. |
| GET | `/api/sampling/samples/{id}/history` | Read stage history. |
| GET, POST | `/api/sampling/samples/{id}/decisions` | Read or append buyer decisions. |
| GET, POST | `/api/sampling/bulkorders` | List or create bulk orders. |
| GET, PUT, DELETE | `/api/sampling/bulkorders/{id}` | View, update, or delete a bulk order. |

For sample creation or replacement, for example:

```json
{ "sampleNo": "SMP-001", "styleId": 1, "colorId": 1, "sampleType": "PROTOTYPE", "roundNo": 1, "quantity": 1, "requestedDate": "2026-01-15", "dueDate": "2026-02-01", "notes": "First sample" }
```

### Sample request and response fields

The complete editable POST/PUT body consists of:

| Field | Required | Meaning and constraints |
| --- | --- | --- |
| `sampleNo` | Yes | Unique sample number, max 30 characters. |
| `styleId` | Yes | Positive ID of a non-archived style in `SAMPLING`. |
| `colorId` | No | Positive color ID; generic or belonging to the style buyer. |
| `sampleType` | Yes | `BUYER_REF`, `PRESENTATION`, `PROTOTYPE`, `REVISION`, `FIT`, `SIZE_SET`, `PP`, or `TOP`. |
| `roundNo` | No | Positive integer; defaults to 1. |
| `parentSampleId` | No | Positive ID of an earlier round of the same style. |
| `sizeLabel` | No | Max 20 characters. |
| `quantity` | No | Positive integer; defaults to 1. |
| `assignedTo` | No | User Service user ID, max 450 characters. |
| `requestedDate`, `dueDate`, `sentDate` | No | Dates; due date cannot precede requested date. |
| `courier`, `trackingNo` | No | Up to 100 characters each. |
| `cost` | No | Decimal from 0 to 99999999.99. |
| `notes` | No | Text. |

A sample cannot be moved to another style; its round must remain earlier than its child rounds. `POST` returns `201`; `PUT`, archive and stage changes return `200`, each with the sample. GET by ID returns the same shape and list GET returns an array. List search (`search`, up to 256 characters) matches sample number, style number, buyer, description, type, stage, assignee, or color. Example **abridged** response: `{ "Id": 1, "SampleNo": "SMP-001", "StyleId": 1, "StyleName": "STYLE-001", "CurrentStageId": 1, "StageName": "Requested", "Quantity": 1, "IsArchived": false, "CreatedBy": "<user-id>" }`.

### Stage and decision operations

The service assigns the REQUESTED stage on creation. To change it, look up a stage ID with `GET /api/sampling/Stages`, then `PUT /api/sampling/samples/{id}/stage` with `{ "stageId": 2 }`. This is an administrator-only update. APPROVED and REJECTED cannot be selected manually: record a buyer decision instead. Other existing stages can be selected; the API does not enforce a fixed sequence. The tracker shows the current stage; SQL triggers write the history. `GET /api/sampling/samples/{id}/history` returns an array of PascalCase objects, for example `{ "Id": 1, "SampleId": 1, "SampleName": "SMP-001", "StageId": 1, "StageName": "Requested", "EnteredAt": "2026-01-15T10:00:00", "ChangedBy": "<user-id>", "Note": null }`.

`GET /api/sampling/samples/{id}/decisions` returns a PascalCase array; each object contains `Id`, `SampleId`, `SampleName`, `Decision`, `DecidedOn`, `BuyerContactId`, `Comments`, `RecordedBy`, and audit fields. `POST` appends a decision and returns `201` with the created object. `decision` and `decidedOn` are required; `buyerContactId` and `comments` are optional. For example:

```json
{ "decision": "APPROVED_WITH_COMMENTS", "decidedOn": "2026-02-01", "buyerContactId": 1, "comments": "Proceed" }
```

The buyer contact, if supplied, must belong to the style buyer. Decisions are append-only: `REJECTED` moves the sample to REJECTED; `REVISE` moves it back to REQUESTED; `APPROVED` and `APPROVED_WITH_COMMENTS` are final and release the style for bulk. Make corrections before final approval. An approved or archived sample and a sample whose style is no longer in sampling cannot be changed. SQL creates stage history automatically, so normal sample deletion is blocked to retain it; an administrator can archive an eligible sample instead. Archive hides it from the tracker, not the sample list. This does not provide an unarchive operation.

### Bulk order CRUD

`GET /api/sampling/bulkorders?page=1&pageSize=25&search=example` returns an array; optional case-insensitive search matches PO number, status, sample number, style number, and buyer name. `GET /api/sampling/bulkorders/{id}` returns one order. `POST /api/sampling/bulkorders` returns `201`; `PUT /api/sampling/bulkorders/{id}` returns `200`; administrator-only `DELETE /api/sampling/bulkorders/{id}` returns `204`. Create with:

```json
{ "sampleId": 1, "priceQuoteId": null, "unitPrice": 12.5, "poNumber": "PO-001", "totalQty": 500, "deliveryDate": "2026-05-01" }
```

Only `sampleId` is required. The sample must be active and finally approved. An optional positive `priceQuoteId` must identify an ACCEPTED quote for the same style; quote APIs are not yet available. `unitPrice` is optional, 0–99999999.99; `poNumber` is optional, max 50; `totalQty` is optional and positive; `deliveryDate` is optional. Bulk starts at `PLANNED`, and style ID is derived from the approved sample. An **abridged** response is `{ "Id": 1, "StyleId": 1, "ApprovedSampleId": 1, "SampleName": "SMP-001", "PriceQuoteId": null, "UnitPrice": 12.5, "PoNumber": "PO-001", "TotalQty": 500, "Status": "PLANNED" }`.

An administrator can replace the editable fields with, for example:

```json
{ "priceQuoteId": null, "unitPrice": 12.5, "poNumber": "PO-001", "totalQty": 500, "deliveryDate": "2026-05-01", "status": "IN_PRODUCTION" }
```

On PUT, `status` is required: `PLANNED`, `IN_PRODUCTION`, `SHIPPED`, or `CLOSED`; the remaining fields follow the create rules. The approved sample and style cannot be changed through this endpoint. Executive users can read and create, including decisions and bulk orders; administrators may also update, archive, and delete. All writes use the User Service ID for SQL audit.

## Sample images

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/sampling/samples/{sampleId}/images` | List photos or upload one. |
| GET, DELETE | `/api/sampling/samples/{sampleId}/images/{imageId}` | Download or delete a photo. |

Upload a `multipart/form-data` field named `file`; JPEG and PNG signatures are accepted, up to 10 MiB. POST returns `201` with `{ "id": 1, "sampleId": 1, "uploadedBy": "<user-id>", "uploadedAt": "2026-01-15T10:00:00" }`. GET on the collection returns an array of those metadata objects. GET by image ID returns binary image data (`image/jpeg` or `image/png`); DELETE returns `204`. An executive can list, upload and download; only an administrator can delete.

Browser upload example, using a file selected by the user:

```javascript
const form = new FormData();
form.append("file", selectedFile);
const response = await fetch("http://localhost:5000/sampling/api/sampling/samples/1/images", {
  method: "POST",
  headers: { Authorization: `Bearer ${accessToken}` },
  body: form
});
if (!response.ok) throw new Error(`Image upload failed: ${response.status}`);
const image = await response.json();
```

Do not set the multipart `Content-Type` manually in a browser: it must include the generated boundary. Downloads require the bearer header too; a plain image URL does not supply it. Fetch the image with authorization, read the response as a `Blob`, and use an object URL if displaying it in the browser; revoke the object URL when it is no longer needed. Signature checks do not fully decode or scan image contents. Downloads are served as attachments with `nosniff`; no arbitrary paths or original file names are used. Images cannot be added or removed after approval or archival. Existing legacy attachment paths are not automatically imported into managed image storage.

Files are stored privately under `moacouture.samplingService/App_Data/SampleImages`, not in `wwwroot` or Git. Give the service account access and back up this folder together with the database. Local storage is not automatically shared across instances or preserved by ephemeral deployments; use persistent shared storage or another storage design before deploying those configurations. File and SQL operations cannot be committed atomically: a crash or failed cleanup can leave an orphan or a `.deleting-*` file. Monitor logs and reconcile files with attachment records before deleting or restoring them.

## Sampling tracker

`GET /api/sampling/tracker?page=1&pageSize=25&search=example` — Administrator or executive

The gateway path is `/sampling/api/sampling/tracker`. `page` is at least 1; `pageSize` is 1–100. Optional case-insensitive `search` is a literal substring of sample number, buyer, season, style, description, color, sample type, stage, or assignee; it is limited to 256 characters. The response is an array containing `id`, `sampleNo`, `buyer`, `season`, `styleNo`, `description`, `colour`, `sampleType`, `roundNo`, `stage`, `dueDate`, `isOverdue`, and `assignedTo`. The `assignedTo` value, when present, is a User Service ID. Example:

```json
[{ "id": 1, "sampleNo": "SMP-001", "buyer": "BUYER1", "season": null, "styleNo": "STYLE-001", "description": "Pullover", "colour": "RED Red", "sampleType": "PROTOTYPE", "roundNo": 1, "stage": "Sample requested / idea created", "dueDate": "2026-02-01T00:00:00", "isOverdue": false, "assignedTo": null }]
```

Each request forwards the bearer token to User Service over the configured connection and checks its **current** roles. A missing or invalid token receives `401`, a user without the required role receives `403`, and User Service failure or timeout receives `503`; no cached authorization is used. This adds a synchronous dependency on User Service. User data is not replicated, but callers must resolve user IDs with User Service when display names are required.

## Sampling audit log

`GET /api/sampling/audit?page=1&pageSize=25` — Administrator or executive

The gateway path is `/sampling/api/sampling/audit`. `page` is 1–21474837; `pageSize` is 1–100. The response is an array ordered by descending audit ID, with `id`, `tableName`, `rowKey`, `action`, `oldValues`, `newValues`, `changedBy`, and `changedAt`. Old and new values are JSON strings or null. Example (values abridged):

```json
[{ "id": 1, "tableName": "Samples", "rowKey": "1", "action": "INSERT", "oldValues": null, "newValues": "{\"Id\":1}", "changedBy": "<user-id>", "changedAt": "2026-01-15T10:00:00" }]
```

Entries may contain sensitive business data; protect them accordingly. `changedBy` is a User Service ID when available. The same live authorization and error behavior as the tracker applies.
