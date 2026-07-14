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
 * Custom email/password authentication system with user profile storage.
 * Saves all users to a 'profiles' table in Supabase.
 */
export const authService = {
  /**
   * Custom email/password sign up
   * Creates a new user account and stores profile in the profiles table
   */
  async signUpWithPassword(email: string, password: string, username: string) {
    // Sign up with Supabase Auth
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          full_name: username,
        },
      },
    });

    if (error) throw error;

    if (data.user) {
      // Create user profile in the database
      const { error: profileError } = await supabase
        .from('profiles')
        .insert([
          {
            id: data.user.id,
            email: data.user.email,
            username,
            full_name: username,
            avatar_url: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);

      if (profileError) {
        console.warn('Profile creation warning (user auth succeeded):', profileError);
      }
    }

    return { session: data.session, user: data.user };
  },

  /**
   * Custom email/password sign in
   */
  async signInWithPassword(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    return { session: data.session, user: data.user };
  },

  /**
   * Get user profile from the database
   */
  async getUserProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /**
   * Update user profile
   */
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

  /*
   * ── Commented out OTP-based authentication ─────────────────
   * Original OTP system for reference. Keeping for future use.
   */

  /*
  async sendOTP(email: string) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    return { email };
  },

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
  */

  async checkSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return { isValid: false, user: null };
    const { data: userData } = await supabase.auth.getUser();
    return { isValid: true, user: userData.user };
  },

  /*
   * ── Commented out Google Sign-In ────────────────────────────
   * Original Google auth for reference. Keeping for future use.
   */

  /*
  async signInWithGoogleIdToken(idToken: string) {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (error) throw error;
    return { session: data.session, user: data.user };
  },
  */

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
};

export default supabase;