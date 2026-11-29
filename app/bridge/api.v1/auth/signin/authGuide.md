# Bridge Sign-in Guide
baseendpoint: https://neupgroup.com/account

Endpoint:

```text
https://neupgroup.com/account/bridge/api.v1/auth/signin
```

## 1. Create an authentication request

```http
GET https://neupgroup.com/account/bridge/api.v1/auth/signin
```

Example response:

```json
{
  "id": "auth-request-uuid",
  "actBefore": "2026-09-03T12:30:00.000Z",
  "expiresOn": "2026-09-03T12:30:00.000Z",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."
}
```

Keep the returned `jwt`. It is used for all following requests.

## 2. Submit the NeupID

```http
POST https://neupgroup.com/account/bridge/api.v1/auth/signin
Authorization: Bearer YOUR_JWT
Content-Type: application/json
```

```json
{
  "neupid": "kishor",
}
```

Successful response:

```json
{
  "neupid": "kishor",
  "continue": "password",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."

}
```

Invalid response:

```json
{
  "neupid": "kishor",
  "error": "neupid.notexists or the code defined in the auth system, same code"
}
```


The NeupID is saved on the authentication request in the database.

## 3. Submit the password

Use the same JWT. The NeupID does not need to be sent again.

```http
POST https://neupgroup.com/account/bridge/api.v1/auth/signin
Authorization: Bearer YOUR_NEWLY_RECEIVED_JWT
Content-Type: application/json
```

```json
{
  "password": "your-password"
}
```

Successful response/s:
There can be multiple form of successful formats.

```json
{
  "continue": "mfaToken",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."  
}
```

```json
{
  "continue": "totpToken",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."  
}
```

```json
{
  "continue": "saveToken",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."
}
```

```json
{
  "continue": "termsApproval",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."
}
```

```json
{
  "continue": "chooseOtpMethod",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."
}
```

```json
{
  "continue": "verifyOtpMethod",
  "jwt": "eyJhbGciOiJIUzI1NiIs..."
} -> things like showing the last 2 digits of the number and asking for the full digit of the phone.
```


The request is moved to the terms-approval step after successful password verification.

## 4. Approve terms

After the password is accepted, the endpoint returns `continue: "termsApproval"`.
Approve the terms using the same JWT. Send only:

```json
{
  "approve": true
}
```

The final response is:

```json
{
  "success": true,
  "continue": "saveTotp",
  "token": "..."
}
```

## JWT expiration

The JWT contains `id`, `actBefore`, `expiresOn`, and `iat`. The `expiresOn` value controls expiration; no `exp` claim is included.

Authentication requests are single-use and expire after the configured timeout. A completed or expired request cannot be reused.

## Refresh the account token

After receiving the final account token, send an empty POST request with the token in `x-auth-account`:

```http
POST /bridge/api.v1/auth/signin
x-auth-account: YOUR_TOKEN
```

The response contains the newly signed token:

```json
{
  "success": true,
  "token": "..."
}
```

### When to refresh

Refresh the account token when an authenticated request returns `401`, after a long idle period, or before the server-side session expires. Use the newly returned `token` for all subsequent requests and discard the old token.

The signin JWT returned by `GET /signin` is a temporary flow token and is not refreshed. If it expires before sign-in is complete, start over with a new `GET` request.

### Refresh failure

If refresh returns `auth.signin.token.invalid` or `auth.signin.token.expired`, discard the token and start a new signin flow.

### Token security

Treat both tokens as secrets. Store them securely, never log them, and send them only over HTTPS.

### Authenticated requests

For `/auth/me` and `/notification/me`, send the final account token using:

```http
x-auth-account: YOUR_TOKEN
```

The notification endpoint also accepts:

```http
Authorization: Bearer YOUR_TOKEN
```

The temporary sign-in JWT must be sent in `Authorization: Bearer YOUR_JWT`. The `x-auth-request` header is not accepted. The `x-auth` header is reserved for refreshing an account token with an empty POST body.

## Messages to show users

The API returns machine-readable error codes. Applications should display these messages:

| Error code | Message to show |
|---|---|
| `auth.signin.request.failed` | We could not start sign-in. Please try again. |
| `auth.signin.request.invalid` | This sign-in request is no longer valid. Please start again. |
| `auth.signin.jwt.required` | Your sign-in session is missing. Please start again. |
| `auth.signin.jwt.invalid` | Your sign-in session is invalid. Please start again. |
| `auth.signin.jwt.expired` | Your sign-in session has expired. Please start again. |
| `auth.signin.neupid.empty` | Please enter your NeupID. |
| `auth.signin.neupid.missing` | Please submit your NeupID before entering your password. |
| `auth.signin.neupid.invalid` | We could not find an account with that NeupID. |
| `auth.signin.password.empty` | Please enter your password. |
| `auth.signin.password.invalid` | The password is incorrect. |
| `auth.signin.terms.empty` | Please approve the terms to continue. |
| `auth.signin.terms.not_approved` | You must approve the terms to continue. |
| `auth.signin.session.failed` | We could not complete sign-in. Please try again. |
| `auth.signin.token.invalid` | Your account token is invalid. Please sign in again. |
| `auth.signin.token.expired` | Your account session has expired. Please sign in again. |
| `notification.auth.invalid` | Your session is invalid. Please sign in again. |
| `notification.request.invalid` | The notification request is invalid. |
| `notification.id.empty` | Please select a notification. |
| `notification.not_found` | Notification not found. |
