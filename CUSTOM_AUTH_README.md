# Custom Email/Password Authentication System

This document explains the new custom email/password authentication system that saves all users to Supabase.

## Overview

The authentication system has been updated from OTP-based (one-time password) authentication to a custom email/password system. All user data is now stored in the Supabase `profiles` table for better user management and data persistence.

## Key Changes

### 1. **Authentication Method**
- **Old**: Email OTP (One-Time Password) + Google OAuth
- **New**: Email/Password registration and login
- **Storage**: All users are saved to the `profiles` table in Supabase

### 2. **Commented Out Features**
The following features have been commented out (not removed) and can be restored if needed:
- OTP-based authentication (`sendOTP`, `verifyOTP`)
- Google OAuth authentication (`signInWithGoogle`)
- All related helper functions and state management

You can find commented code in:
- `/lib/supabase.ts` - Auth service methods
- `/context/GlobalProvider.tsx` - Auth hooks and state management
- `/app/(auth)/sign-in.tsx` - Sign-in UI (old code preserved)
- `/app/(auth)/sign-up.tsx` - Sign-up UI (old code preserved)

## Database Setup

### Creating the Profiles Table

Run the SQL migration to create the profiles table:

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Copy and paste the contents of `supabase_migrations_profiles.sql`
4. Execute the query

**What it creates:**
- `profiles` table with user profile data
- Indexes on `email` and `username` for fast lookups
- Row Level Security (RLS) policies for data protection
- Auto-timestamp triggers for `created_at` and `updated_at`

### Profiles Table Schema

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY (references auth.users)
  email VARCHAR(255) NOT NULL UNIQUE
  username VARCHAR(100) NOT NULL UNIQUE
  full_name VARCHAR(255)
  avatar_url TEXT
  bio TEXT
  created_at TIMESTAMP WITH TIME ZONE
  updated_at TIMESTAMP WITH TIME ZONE
)
```

## Updated Auth Functions

### In `lib/supabase.ts`

#### `signUpWithPassword(email, password, username)`
- Creates a new user account with Supabase Auth
- Saves user profile to the `profiles` table
- Returns: `{ session, user }`

#### `signInWithPassword(email, password)`
- Authenticates user with email and password
- Returns: `{ session, user }`

#### `getUserProfile(userId)`
- Retrieves user profile from the database
- Returns: User profile object

#### `updateUserProfile(userId, updates)`
- Updates user profile data
- Returns: Updated profile object

### In `context/GlobalProvider.tsx`

#### `signUp(email, password, username)`
- Handles registration flow
- Saves user to Supabase Auth and profiles table
- Registers device for notifications
- Returns: `{ user }`

#### `signIn(email, password)`
- Handles login flow
- Returns: `{ user }`

#### `logout()`
- Signs out user and clears cache
- Returns: `Promise<void>`

## UI Changes

### Sign-In Screen (`/app/(auth)/sign-in.tsx`)
- **Old**: Email input + OTP verification flow
- **New**: Email and password inputs
- Direct login on form submission
- No OTP verification screen needed

### Sign-Up Screen (`/app/(auth)/sign-up.tsx`)
- **Old**: Username and email (with OTP verification)
- **New**: Username, email, password, and confirm password
- Password validation (minimum 6 characters)
- Password confirmation matching
- Direct signup on form submission

## Usage Example

### Sign Up
```typescript
const { signUp } = useGlobalContext();

await signUp(
  "user@example.com",
  "SecurePassword123",
  "john_doe"
);
// User is automatically logged in and redirected
```

### Sign In
```typescript
const { signIn } = useGlobalContext();

await signIn("user@example.com", "SecurePassword123");
// User is automatically logged in and redirected
```

### Logout
```typescript
const { logout } = useGlobalContext();

await logout();
// User is logged out and all cache is cleared
```

## Security Considerations

1. **Password Requirements**
   - Minimum 6 characters
   - Should include uppercase, lowercase, numbers for better security
   - Consider adding password strength validation

2. **Row Level Security (RLS)**
   - Users can only read/update their own profile
   - Implemented in the database

3. **Email Uniqueness**
   - Email is enforced as unique in the database
   - Username is also enforced as unique

4. **HTTPS Required**
   - Always use HTTPS in production
   - Supabase automatically handles SSL certificates

## Restoring Old Features

If you want to restore OTP or Google OAuth authentication:

1. Uncomment the code in:
   - `/lib/supabase.ts`
   - `/context/GlobalProvider.tsx`
   - `/app/(auth)/sign-in.tsx`
   - `/app/(auth)/sign-up.tsx`

2. Update the UI components to display the old options

3. Test thoroughly before deploying

## Migration from OTP to Password

If users previously registered with OTP:

1. They can still use their email to login with a new password
2. Supabase Auth will handle the account linking
3. Their profile will be created automatically on first password login

## Troubleshooting

### "User already exists" error
- Check if the email is already registered in Supabase Auth
- Verify the profiles table was created correctly

### "Invalid password" error
- Password must be at least 6 characters
- Check for special characters that might need escaping

### Profile not created
- Verify the profiles table exists
- Check RLS policies are correctly configured
- Review Supabase function logs for errors

## Next Steps

1. ✅ Run the SQL migration to create the profiles table
2. ✅ Test the sign-up and sign-in flows
3. ✅ Verify user data is saved to the profiles table
4. ✅ Test logout and cache clearing
5. ✅ Deploy to production

## Reverting to Old System

The old OTP and Google OAuth code is fully preserved and commented out. To revert:

1. Uncomment all commented code sections
2. Remove or comment out the new password-based functions
3. Update UI components back to original
4. Test thoroughly

---

**Last Updated**: 2024
**System**: Custom Email/Password Authentication with Supabase Profiles Table
