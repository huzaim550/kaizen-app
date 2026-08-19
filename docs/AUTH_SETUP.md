# Manzar Auth Setup (Supabase)

The app uses **email + password** accounts. A **6-digit email code (OTP)** is used in two places:

1. **Signup verification** — after creating an account, the user types the code to activate it.
2. **Password reset** — "Forgot password?" emails a code; after verifying it the user sets a new password.

For this to work you must do the three steps below in the Supabase Dashboard **once**.

---

## 1. Run the database migration

Dashboard → **SQL Editor** → New query → paste the contents of
[`supabase_migrations_auth_v2.sql`](../supabase_migrations_auth_v2.sql) → **Run**.

This:
- creates profiles **automatically** via a trigger whenever someone signs up
  (fixes the old bug where profile creation silently failed),
- adds an INSERT policy on `profiles`,
- backfills profiles for existing users.

## 2. Turn on email confirmation

Dashboard → **Authentication → Sign In / Providers → Email**:

- **Confirm email**: **ON** ✅
- Minimum password length: 6 (or higher if you like)

## 3. Set up custom SMTP (required before editing templates)

Supabase does not allow customizing email templates on its built-in mailer —
you must connect your own SMTP first. **Resend** is free (3,000 emails/month)
and takes ~10 minutes:

1. Sign up at https://resend.com → **Domains → Add Domain** → `manzaronline.site`.
2. Add the DNS records Resend shows you in **Cloudflare → DNS** (set them to
   **DNS only** / grey cloud, not proxied) → click **Verify** in Resend.
3. Resend → **API Keys → Create API Key** → copy the `re_...` key.
4. Supabase → **Authentication → Emails → SMTP Settings** → enable Custom SMTP:

   | Field | Value |
   |---|---|
   | Sender email | `noreply@manzaronline.site` |
   | Sender name | `Manzar` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the `re_...` API key |

5. **Authentication → Rate Limits** → raise "Rate limit for sending emails"
   from the default 2/hour to e.g. 30–100/hour.

## 4. Put the 6-digit code in the email templates

Dashboard → **Authentication → Emails → Templates**.

By default Supabase sends a *link*; the app expects a *code*. Edit these two templates so the body contains `{{ .Token }}` (that variable renders the 6-digit code):

**Confirm signup** — replace the body with something like:

```html
<h2>Welcome to Manzar!</h2>
<p>Enter this code in the app to verify your email:</p>
<h1 style="letter-spacing: 4px;">{{ .Token }}</h1>
<p>The code expires in 1 hour. If you didn't create an account, ignore this email.</p>
```

**Reset password** — replace the body with something like:

```html
<h2>Reset your Manzar password</h2>
<p>Enter this code in the app to continue:</p>
<h1 style="letter-spacing: 4px;">{{ .Token }}</h1>
<p>The code expires in 1 hour. If you didn't request this, ignore this email.</p>
```

### Code length must be 6

The app validates codes as exactly 6 digits (`verify-otp.tsx`, `forgot-password.tsx`),
but Supabase lets projects send longer codes. Check Dashboard →
**Authentication → Sign In / Providers → Email → Email OTP Length** and make
sure it is set to **6** — if it's 8 (or anything else), every code the app
submits is rejected with "That code is invalid or has expired".

---

## How the flows work in the app

- **Sign up** (`app/(auth)/sign-up.tsx`) → `supabase.auth.signUp` → routed to
  `verify-otp` screen → `verifyOtp({ type: 'signup' })` → logged in.
- **Sign in** (`app/(auth)/sign-in.tsx`) → clear error messages; unverified
  accounts get offered a fresh code.
- **Forgot password** (`app/(auth)/forgot-password.tsx`) →
  `resetPasswordForEmail` → `verifyOtp({ type: 'recovery' })` →
  `auth.updateUser({ password })` → logged in.

Profiles live in `public.profiles` and are created by the DB trigger — the
app never inserts into that table directly.
