// Supabase SDK
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Environment Configuration
 *
 * EXPO_PUBLIC_* vars are inlined by Expo/Metro at build time, so they're
 * read straight from process.env — no need to route them through
 * app.config.ts `extra` the way Appwrite's vars were.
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
 * AsyncStorage (equivalent to how Appwrite's Account SDK persisted its
 * session cookie/token under the hood).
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
 * Auth Service
 *
 * Mirrors the shape of the old `authService` object from lib/appwrite.ts
 * so the rest of the app (GlobalProvider, once you send it over) needs
 * minimal changes to its call sites.
 */
export const authService = {
  /**
   * Send OTP — Supabase's email OTP flow creates the user if they don't
   * exist (shouldCreateUser: true) and sends a 6-digit code by default
   * when your Supabase email template uses {{ .Token }} instead of a
   * magic link. Configure this under Authentication -> Email Templates.
   */
  async sendOTP(email: string) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    return { email };
  },

  /**
   * Verify the 6-digit code the user received by email.
   * type: 'email' is the OTP-by-code flow (not magic link).
   */
  async verifyEmailToken(email: string, code: string, name?: string) {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'email',
    });
    if (error) {
      if (error.status === 401 || error.message?.toLowerCase().includes('expired')) {
        throw new Error('Invalid or expired verification code');
      }
      throw error;
    }

    if (name && data.user) {
      await supabase.auth.updateUser({ data: { full_name: name } });
    }

    return { session: data.session, user: data.user };
  },

  async checkSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return { isValid: false, user: null };
    const { data: userData } = await supabase.auth.getUser();
    return { isValid: true, user: userData.user };
  },

  /**
   * Google Sign-In
   *
   * Unlike Appwrite (which needed a custom Function to verify the ID
   * token server-side), Supabase's signInWithIdToken() does that
   * verification itself against Google — no custom backend function
   * needed. Just pass the ID token from @react-native-google-signin.
   */
  async signInWithGoogleIdToken(idToken: string) {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (error) throw error;
    return { session: data.session, user: data.user };
  },

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
};

export default supabase;