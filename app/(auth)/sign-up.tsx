import { useState } from "react";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, ScrollView } from "react-native";
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert } from "../../components/CustomAlert";
import { AppAuthError } from "../../lib/supabase";
import { styles } from "../../styles/sign-up.styles";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * SignUp Component
 *
 * Email/password registration. After sign-up the user verifies their email
 * with a 6-digit code on the verify-otp screen before being logged in.
 */
const SignUp = () => {
  const { signUp } = useGlobalContext();

  const [isSubmitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  /** Validates form fields and creates the account. */
  const submit = async () => {
    const username = form.username.trim();
    const email = form.email.trim();

    if (!email || !username || !form.password || !form.confirmPassword) {
      showErrorAlert("Missing information", "Please fill in all fields");
      return;
    }

    if (username.length < 3) {
      showErrorAlert("Invalid username", "Username must be at least 3 characters");
      return;
    }

    if (!EMAIL_REGEX.test(email)) {
      showErrorAlert("Invalid email", "Please enter a valid email address");
      return;
    }

    if (form.password.length < 6) {
      showErrorAlert("Weak password", "Password must be at least 6 characters");
      return;
    }

    if (form.password !== form.confirmPassword) {
      showErrorAlert("Password mismatch", "Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const { needsVerification } = await signUp(email, form.password, username);

      if (needsVerification) {
        // Email confirmation required: enter the 6-digit code from the email
        router.push({ pathname: "/(auth)/verify-otp", params: { email } });
      } else {
        router.replace("/(tabs)/explore");
      }
    } catch (error) {
      if (error instanceof AppAuthError && error.code === "user_exists") {
        showErrorAlert("Account exists", error.message);
      } else {
        const message = error instanceof Error ? error.message : "Failed to create account";
        showErrorAlert("Sign up failed", message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Loader isLoading={isSubmitting} />

      <ScrollView>
        <View style={styles.contentContainer}>
          <Text style={styles.title}>
            Sign Up to Manzar
          </Text>

          <FormField
            title="Username"
            value={form.username}
            handleChangeText={(e) => setForm({ ...form, username: e })}
            otherStyles={styles.fieldSpacing}
          />

          <FormField
            title="Email"
            value={form.email}
            handleChangeText={(e) => setForm({ ...form, email: e })}
            otherStyles={styles.fieldSpacing}
            keyboardType="email-address"
          />

          <FormField
            title="Password"
            value={form.password}
            handleChangeText={(e) => setForm({ ...form, password: e })}
            otherStyles={styles.fieldSpacing}
            secureTextEntry
          />

          <FormField
            title="Confirm Password"
            value={form.confirmPassword}
            handleChangeText={(e) => setForm({ ...form, confirmPassword: e })}
            otherStyles={styles.fieldSpacing}
            secureTextEntry
          />

          <CustomButton
            title="Create Account"
            handlePress={submit}
            containerStyles={styles.button}
            isLoading={isSubmitting}
          />

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Have an account already?
            </Text>
            <Link href="/sign-in" style={styles.footerLink}>
              Login
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SignUp;
