import { useState } from "react";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, ScrollView } from "react-native";
import Colors from "../../constants/Colors";
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert } from "../../components/CustomAlert";
import { styles } from "../../styles/sign-up.styles";

/**
 * SignUp Component
 * 
 * Custom email/password registration system
 * All users are stored in the Supabase profiles table
 * 
 * Features:
 * - Email/password registration
 * - Form validation for required fields
 * - Loading states for better UX
 * - Automatic navigation after successful registration
 */
const SignUp = () => {
  const { signUp, loading } = useGlobalContext();

  const [isSubmitting, setSubmitting] = useState(false);
  
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  /**
   * Handles email/password sign-up process
   * Validates form fields and creates account
   */
  const submit = async () => {
    if (!form.email || !form.username || !form.password || !form.confirmPassword) {
      showErrorAlert("Error", "Please fill in all fields");
      return;
    }

    if (form.password !== form.confirmPassword) {
      showErrorAlert("Error", "Passwords do not match");
      return;
    }

    if (form.password.length < 6) {
      showErrorAlert("Error", "Password must be at least 6 characters");
      return;
    }

    setSubmitting(true);
    try {
      await signUp(form.email, form.password, form.username);
      router.replace("/(tabs)/explore");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create account";
      showErrorAlert("Error", message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Loader isLoading={loading && isSubmitting} />
      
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