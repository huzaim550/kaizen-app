import { useState } from "react";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import Colors from "../../constants/Colors";
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert, showCustomAlert } from "../../components/CustomAlert";
import { AppAuthError } from "../../lib/supabase";
import { styles } from "../../styles/sign-in.styles";

/**
 * SignIn Component
 *
 * Email/password login with a forgot-password entry point. Unverified
 * accounts are routed to the OTP verification screen with a fresh code.
 */
const SignIn = () => {
  const { signIn, resendSignupOtp } = useGlobalContext();

  const [isSubmitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  /** Offer to re-send the verification code and continue on the OTP screen. */
  const handleUnverifiedEmail = (message: string) => {
    showCustomAlert(
      "Email not verified",
      message,
      [
        {
          text: "Send code",
          style: "default",
          onPress: async () => {
            try {
              await resendSignupOtp(email);
            } catch (err) {
              // Not fatal: a valid code may already be in their inbox
              console.warn("Resend verification code failed:", err);
            }
            router.push({ pathname: "/(auth)/verify-otp", params: { email: email.trim() } });
          },
        },
        { text: "Cancel", style: "cancel", onPress: () => {} },
      ]
    );
  };

  /** Validates inputs and authenticates the user. */
  const submit = async () => {
    if (!email.trim() || !password) {
      showErrorAlert("Missing information", "Please enter both email and password");
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace("/(tabs)/explore");
    } catch (error) {
      if (error instanceof AppAuthError && error.code === "email_not_confirmed") {
        handleUnverifiedEmail(error.message);
      } else {
        const errorMessage = error instanceof Error ? error.message : "Failed to sign in";
        showErrorAlert("Sign in failed", errorMessage);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <View style={styles.contentContainer}>
          <Text style={styles.title}>
            Log in to Manzar
          </Text>

          <FormField
            title="Email"
            value={email}
            handleChangeText={setEmail}
            otherStyles={styles.fieldSpacing}
            keyboardType="email-address"
          />

          <FormField
            title="Password"
            value={password}
            handleChangeText={setPassword}
            otherStyles={styles.fieldSpacing}
            secureTextEntry
          />

          <TouchableOpacity
            onPress={() => router.push("/(auth)/forgot-password")}
            style={{ alignSelf: "flex-end", marginTop: 12 }}
          >
            <Text style={{ color: Colors.dark.buttonBackground, fontSize: 14, fontWeight: "600" }}>
              Forgot password?
            </Text>
          </TouchableOpacity>

          <CustomButton
            title="Sign In"
            handlePress={submit}
            containerStyles={styles.button}
            isLoading={isSubmitting}
          />

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Don&apos;t have an account?
            </Text>
            <Link
              href="/sign-up"
              style={styles.footerLink}
            >
              Sign Up
            </Link>
          </View>
        </View>
      </ScrollView>

      <Loader isLoading={isSubmitting} />
    </SafeAreaView>
  );
};

export default SignIn;
