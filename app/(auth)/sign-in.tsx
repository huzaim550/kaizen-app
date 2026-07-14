import { useState } from "react";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, ScrollView } from "react-native";
import Colors from "../../constants/Colors";
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert } from "../../components/CustomAlert";
import { styles } from "../../styles/sign-in.styles";

/**
 * SignIn Component
 * 
 * Custom email/password authentication system
 * Users are stored in the Supabase profiles table
 * 
 * Features:
 * - Email/password login
 * - Form validation and error handling
 * - Loading states for better UX
 * - Automatic navigation after successful authentication
 */
const SignIn = () => {
  const { signIn, loading } = useGlobalContext();
  
  const [isSubmitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  /**
   * Handles email/password sign-in process
   * Validates inputs and authenticates user
   */
  const submit = async () => {
    if (!email || !password) {
      showErrorAlert("Error", "Please enter both email and password");
      return;
    }
    
    if (loading) return;

    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace("/(tabs)/explore");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign in';
      showErrorAlert("Error", errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <View style={styles.contentContainer}>
          <Text style={styles.title}>
            Log in to Kaizen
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

          <CustomButton
            title="Sign In"
            handlePress={submit}
            containerStyles={styles.button}
            isLoading={loading || isSubmitting}
          />

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Don't have an account?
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
      
      <Loader isLoading={isSubmitting && loading} />
    </SafeAreaView>
  );
};

export default SignIn;