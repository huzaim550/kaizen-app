// Supabase SDK
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Environment Configuration
 *
 * EXPO_PUBLIC_* vars are inlined by Expo/Metro at build time, so they're
 * read straight from process.env.
 */
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('Missing Supabase configuration (EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY).');
}

/**
 * Supabase Client
 *
 * Single client instance shared across the app. Session is persisted to
 * AsyncStorage.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // we're on native, not web
  },
});

/**
 * Auth error thrown by authService with a user-friendly message and a
 * machine-readable code the UI can branch on (e.g. route to verification).
 */
export type AuthErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'user_exists'
  | 'invalid_otp'
  | 'rate_limited'
  | 'weak_password'
  | 'network'
  | 'unknown';

export class AppAuthError extends Error {
  code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'AppAuthError';
  }
}

/** Map raw Supabase auth errors to friendly messages the UI can show directly. */
function mapAuthError(error: any): AppAuthError {
  const msg = (error?.message || '').toLowerCase();
  const code = error?.code || '';

  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return new AppAuthError('invalid_credentials', 'Incorrect email or password. Please try again.');
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return new AppAuthError('email_not_confirmed', 'Your email is not verified yet. Enter the code we sent you to finish setting up your account.');
  }
  if (code === 'user_already_exists' || msg.includes('already registered') || msg.includes('already been registered')) {
    return new AppAuthError('user_exists', 'An account with this email already exists. Try signing in instead.');
  }
  if (code === 'otp_expired' || msg.includes('expired') || msg.includes('invalid token') || msg.includes('token has expired')) {
    return new AppAuthError('invalid_otp', 'That code is invalid or has expired. Request a new one and try again.');
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || msg.includes('rate limit') || msg.includes('too many requests')) {
    return new AppAuthError('rate_limited', 'Too many attempts. Please wait a minute and try again.');
  }
  if (code === 'weak_password' || msg.includes('password should be')) {
    return new AppAuthError('weak_password', 'Password is too weak. Use at least 6 characters.');
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return new AppAuthError('network', 'Could not reach the server. Check your internet connection and try again.');
  }
  return new AppAuthError('unknown', error?.message || 'Something went wrong. Please try again.');
}

/**
 * Auth Service
 *
 * Email/password authentication with 6-digit email OTP codes for
 * signup verification and password recovery. User profiles are created
 * automatically by a database trigger (see supabase_migrations_auth_v2.sql).
 */
export const authService = {
  /**
   * Email/password sign up.
   * The profiles row is created by the `handle_new_user` DB trigger from the
   * metadata passed here — no client-side insert (it used to fail silently
   * against RLS).
   *
   * With "Confirm email" enabled in Supabase, `session` is null until the
   * user verifies with the emailed 6-digit code.
   */
  async signUpWithPassword(email: string, password: string, username: string) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          username,
          full_name: username,
        },
      },
    });

    if (error) throw mapAuthError(error);

    // Supabase quirk: signing up with an existing confirmed email returns a
    // fake "obfuscated" user with an empty identities array instead of an error.
    if (data.user && Array.isArray((data.user as any).identities) && (data.user as any).identities.length === 0) {
      throw new AppAuthError('user_exists', 'An account with this email already exists. Try signing in instead.');
    }

    return {
      session: data.session,
      user: data.user,
      needsVerification: !data.session,
    };
  },

  /** Email/password sign in. */
  async signInWithPassword(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) throw mapAuthError(error);

    return { session: data.session, user: data.user };
  },

  /** Verify the 6-digit signup confirmation code. Creates a session. */
  async verifySignupOtp(email: string, token: string) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'signup',
    });

    if (error) throw mapAuthError(error);

    return { session: data.session, user: data.user };
  },

  /** Re-send the signup confirmation code. */
  async resendSignupOtp(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
    });

    if (error) throw mapAuthError(error);
  },

  /** Start password recovery: emails a 6-digit code. */
  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    if (error) throw mapAuthError(error);
  },

  /** Verify the 6-digit recovery code. Creates a session so the password can be updated. */
  async verifyRecoveryOtp(email: string, token: string) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'recovery',
    });

    if (error) throw mapAuthError(error);

    return { session: data.session, user: data.user };
  },

  /** Set a new password for the currently authenticated user. */
  async updatePassword(newPassword: string) {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw mapAuthError(error);
    return { user: data.user };
  },

  /** Get user profile from the database. */
  async getUserProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /** Update user profile. */
  async updateUserProfile(userId: string, updates: any) {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async checkSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return { isValid: false, user: null };
    const { data: userData } = await supabase.auth.getUser();
    return { isValid: true, user: userData.user };
  },

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
};

export default supabase;
