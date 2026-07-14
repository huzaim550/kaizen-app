# Quick Setup Guide - Custom Email/Password Authentication

## 🎯 Setup Checklist

### Step 1: Create the Database Table (REQUIRED)

1. **Open Supabase Dashboard**
   - Go to https://app.supabase.com
   - Select your project

2. **Run SQL Migration**
   - Click "SQL Editor" in left sidebar
   - Click "New Query"
   - Copy entire contents of `supabase_migrations_profiles.sql`
   - Paste into the editor
   - Click "Run"

3. **Verify Table Created**
   - Go to "Table Editor"
   - You should see `profiles` table
   - Check columns: id, email, username, full_name, avatar_url, bio, created_at, updated_at

### Step 2: Test the Application

#### Test Sign Up (New User)
1. Open the app and go to Sign Up screen
2. Enter:
   - Username: `testuser123`
   - Email: `test@example.com`
   - Password: `TestPassword123`
   - Confirm: `TestPassword123`
3. Click "Create Account"
4. You should be logged in and redirected to home

#### Verify in Supabase
1. Go to Supabase Dashboard
2. SQL Editor
3. Run this query:
   ```sql
   SELECT * FROM public.profiles;
   ```
4. You should see your test user

#### Test Login (Existing User)
1. Logout from the app
2. Go to Sign In screen
3. Enter:
   - Email: `test@example.com`
   - Password: `TestPassword123`
4. Click "Sign In"
5. You should be logged in

#### Test Invalid Password
1. Go to Sign In
2. Enter email: `test@example.com`
3. Enter wrong password: `WrongPassword`
4. You should see error: "Invalid login credentials"

#### Test Logout
1. In the app, find logout button
2. Click logout
3. You should be redirected to Sign In screen
4. Cache should be cleared

### Step 3: Monitor Supabase Logs

1. **Check Authentication Logs**
   - Supabase Dashboard > Authentication > Logs
   - Look for successful sign ups/logins

2. **Check Profile Data**
   - Supabase Dashboard > Table Editor > profiles
   - Verify users appear after sign up

3. **Check Row Level Security**
   - Supabase Dashboard > SQL Editor
   - Run: `SELECT * FROM public.profiles;`
   - You should only see your own profile if RLS is working

## 🧪 Test Cases

### ✅ Happy Path - Sign Up
```
Input: email=test@example.com, password=Pass123, username=testuser
Expected: User created, logged in, redirected to home
Verify: User appears in profiles table
```

### ✅ Happy Path - Sign In
```
Input: email=test@example.com, password=Pass123
Expected: Logged in, redirected to home
Verify: Session created, user ID in context
```

### ❌ Error Case - Weak Password
```
Input: email=test@example.com, password=12345, username=testuser
Expected: Error "Password must be at least 6 characters"
```

### ❌ Error Case - Password Mismatch
```
Input: email=test@example.com, password=Pass123, confirm=Different
Expected: Error "Passwords do not match"
```

### ❌ Error Case - Duplicate Email
```
Input: email=existing@example.com (already used)
Expected: Error "User already registered"
```

### ❌ Error Case - Invalid Email
```
Input: email=invalidemail, password=Pass123
Expected: Error about invalid email format
```

### ❌ Error Case - Wrong Password
```
Input: email=test@example.com, password=WrongPass
Expected: Error "Invalid login credentials"
```

## 🔍 Debugging Tips

### Check User Creation in Console
```typescript
// In your React component or browser console
const { user } = useGlobalContext();
console.log('Current user:', user);
console.log('User ID:', user?.id);
console.log('User email:', user?.email);
```

### View All Users (Supabase)
```sql
SELECT id, email, username, created_at FROM public.profiles ORDER BY created_at DESC;
```

### View Session
```sql
-- Check active sessions
SELECT * FROM auth.sessions WHERE user_id = 'USER_ID';

-- Find user ID by email
SELECT id FROM auth.users WHERE email = 'test@example.com';
```

### Check RLS Policies
```sql
SELECT * FROM auth.users WHERE email = 'test@example.com';
```

### Clear Test Data
```sql
-- Delete test users (be careful!)
DELETE FROM public.profiles WHERE email = 'test@example.com';
DELETE FROM auth.users WHERE email = 'test@example.com';
```

## 📱 Mobile Testing

### iOS
```bash
npm run ios
# or
expo run:ios
```

### Android
```bash
npm run android
# or
expo run:android
```

### Web (Expo Web)
```bash
npm run web
# or
expo start --web
```

## 🚀 Performance Testing

### Load Testing Passwords
```sql
-- Test that passwords are hashed properly
SELECT COUNT(*) FROM auth.users;
```

### Profile Table Performance
```sql
-- Check indexes are working
EXPLAIN ANALYZE SELECT * FROM public.profiles WHERE email = 'test@example.com';
```

## 📊 Analytics

### User Sign-Ups Over Time
```sql
SELECT 
  DATE(created_at) as signup_date,
  COUNT(*) as new_users
FROM public.profiles
GROUP BY DATE(created_at)
ORDER BY signup_date DESC;
```

### Active Users This Week
```sql
SELECT COUNT(DISTINCT id) as active_users
FROM public.profiles
WHERE created_at >= NOW() - INTERVAL '7 days';
```

## 🔐 Security Testing

### Test RLS Policies
1. Sign up with User A
2. Try to query other users' data
3. You should only see User A's profile

### Test Password Hashing
1. Check Supabase > Users
2. Passwords should never be visible as plain text
3. Passwords stored in `auth.users` table as hashes

### Test Session Security
1. Sign in to app
2. Check browser/app storage
3. Session token should be stored (not password)

## 🎓 Learning Resources

- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [React Context API](https://react.dev/reference/react/useContext)
- [Expo Router](https://expo.dev/docs/routing/introduction/)
- [TypeScript Guide](https://www.typescriptlang.org/docs/)

## ❓ Common Issues & Solutions

### "Profiles table not found"
**Solution:** Run the SQL migration in Supabase SQL Editor

### "User not appearing in profiles table"
**Solution:** Check RLS policies - your user may only see their own profile

### "Password validation not working"
**Solution:** Check that Supabase Auth password policy is set correctly in Dashboard

### "Sign in always fails"
**Solution:** Verify email/password are correct; check Supabase Auth logs

### "Logout not clearing cache"
**Solution:** Check that clearAppCache function is working properly

## ✨ Next Steps

1. ✅ Create profiles table with SQL migration
2. ✅ Test sign up with new user
3. ✅ Verify data in Supabase dashboard
4. ✅ Test sign in with correct credentials
5. ✅ Test error cases
6. ✅ Deploy to staging environment
7. ✅ Run full integration tests
8. ✅ Deploy to production

## 📞 Support

If you encounter issues:

1. **Check the logs**
   - Supabase Dashboard > Logs
   - Browser console for errors

2. **Review documentation**
   - `CUSTOM_AUTH_README.md` - Full system documentation
   - `AUTH_SYSTEM_CHANGES.md` - What changed

3. **Check Supabase Status**
   - https://status.supabase.com/

---

**Status:** Ready to test
**Last Updated:** 2024
