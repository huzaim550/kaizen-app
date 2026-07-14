import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, TouchableOpacity } from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert, showSuccessAlert } from "../../components/CustomAlert";
import Colors from "../../constants/Colors";
import { styles } from "../../styles/verify-otp.styles";

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * VerifyOTP Component
 *
 * Signup email verification: the user enters the 6-digit code sent to their
 * email to activate the account and get logged in.
 */
const VerifyOTP = () => {
  const { email } = useLocalSearchParams<{ email: string }>();
  const { verifySignupOtp, resendSignupOtp } = useGlobalContext();

  const [code, setCode] = useState("");
  const [isSubmitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  // No email to verify — nothing to do here
  useEffect(() => {
    if (!email) {
      router.replace("/(auth)/sign-up");
    }
  }, [email]);

  // Cooldown ticker for the resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const submit = async () => {
    const token = code.trim();
    if (token.length !== 6 || !/^\d{6}$/.test(token)) {
      showErrorAlert("Invalid code", "Please enter the 6-digit code from your email");
      return;
    }

    setSubmitting(true);
    try {
      await verifySignupOtp(email as string, token);
      // isLogged flips to true — the auth layout also redirects, this makes it explicit
      router.replace("/(tabs)/explore");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Verification failed";
      showErrorAlert("Verification failed", message);
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    if (resendCooldown > 0) return;
    try {
      await resendSignupOtp(email as string);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      showSuccessAlert("Code sent", `A new verification code was sent to ${email}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not resend the code";
      showErrorAlert("Resend failed", message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Loader isLoading={isSubmitting} />

      <View style={styles.contentContainer}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name="email-check-outline"
            size={60}
            color={Colors.dark.buttonBackground}
          />
        </View>

        <Text style={styles.title}>Verify your email</Text>

        <Text style={styles.subtitle}>
          We sent a 6-digit code to{'\n'}
          <Text style={styles.emailText}>{email}</Text>
        </Text>

        <View style={styles.otpContainer}>
          <FormField
            title="Verification Code"
            value={code}
            handleChangeText={setCode}
            keyboardType="numeric"
          />
        </View>

        <CustomButton
          title="Verify"
          handlePress={submit}
          containerStyles={styles.button}
          isLoading={isSubmitting}
        />

        <View style={styles.footer}>
          <Text style={styles.footerText}>Didn&apos;t get the code?</Text>
          <TouchableOpacity onPress={resend} disabled={resendCooldown > 0}>
            <Text style={[styles.resendText, resendCooldown > 0 && styles.resendDisabled]}>
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend"}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.resendButton} onPress={() => router.replace("/(auth)/sign-in")}>
          <Text style={styles.footerText}>Back to sign in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default VerifyOTP;
