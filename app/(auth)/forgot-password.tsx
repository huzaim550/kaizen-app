import { useEffect, useState } from "react";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CustomButton, FormField, Loader } from "../../components";
import { useGlobalContext } from "../../context/GlobalProvider";
import { showErrorAlert, showSuccessAlert } from "../../components/CustomAlert";
import Colors from "../../constants/Colors";
import { styles } from "../../styles/verify-otp.styles";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_SECONDS = 60;

type Step = 'email' | 'code' | 'password';

/**
 * ForgotPassword Component
 *
 * Three-step password recovery:
 * 1. Enter account email → a 6-digit code is emailed
 * 2. Enter the code (verified via Supabase recovery OTP)
 * 3. Set a new password → logged in and sent to the app
 */
const ForgotPassword = () => {
  const { requestPasswordReset, verifyRecoveryOtp, completePasswordReset } = useGlobalContext();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Cooldown ticker for the resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const sendCode = async () => {
    if (!EMAIL_REGEX.test(email.trim())) {
      showErrorAlert("Invalid email", "Please enter a valid email address");
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('code');
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not send the reset code";
      showErrorAlert("Reset failed", message);
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async () => {
    const token = code.trim();
    if (token.length !== 6 || !/^\d{6}$/.test(token)) {
      showErrorAlert("Invalid code", "Please enter the 6-digit code from your email");
      return;
    }

    setSubmitting(true);
    try {
      await verifyRecoveryOtp(email, token);
      setStep('password');
    } catch (error) {
      const message = error instanceof Error ? error.message : "Verification failed";
      showErrorAlert("Verification failed", message);
    } finally {
      setSubmitting(false);
    }
  };

  const saveNewPassword = async () => {
    if (password.length < 6) {
      showErrorAlert("Weak password", "Password must be at least 6 characters");
      return;
    }
    if (password !== confirmPassword) {
      showErrorAlert("Password mismatch", "Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordReset(password);
      showSuccessAlert("Password updated", "Your password has been changed and you are now signed in.");
      router.replace("/(tabs)/explore");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not update the password";
      showErrorAlert("Update failed", message);
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    if (resendCooldown > 0) return;
    try {
      await requestPasswordReset(email);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      showSuccessAlert("Code sent", `A new reset code was sent to ${email}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not resend the code";
      showErrorAlert("Resend failed", message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Loader isLoading={isSubmitting} />

      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.contentContainer}>
          <View style={styles.iconContainer}>
            <MaterialCommunityIcons
              name={step === 'password' ? "lock-reset" : "email-lock"}
              size={60}
              color={Colors.dark.buttonBackground}
            />
          </View>

          {step === 'email' && (
            <>
              <Text style={styles.title}>Forgot your password?</Text>
              <Text style={styles.subtitle}>
                Enter your account email and we&apos;ll send you{'\n'}a 6-digit reset code.
              </Text>

              <View style={styles.otpContainer}>
                <FormField
                  title="Email"
                  value={email}
                  handleChangeText={setEmail}
                  keyboardType="email-address"
                />
              </View>

              <CustomButton
                title="Send Reset Code"
                handlePress={sendCode}
                containerStyles={styles.button}
                isLoading={isSubmitting}
              />
            </>
          )}

          {step === 'code' && (
            <>
              <Text style={styles.title}>Enter the code</Text>
              <Text style={styles.subtitle}>
                We sent a 6-digit code to{'\n'}
                <Text style={styles.emailText}>{email}</Text>
              </Text>

              <View style={styles.otpContainer}>
                <FormField
                  title="Reset Code"
                  value={code}
                  handleChangeText={setCode}
                  keyboardType="numeric"
                />
              </View>

              <CustomButton
                title="Verify Code"
                handlePress={verifyCode}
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
            </>
          )}

          {step === 'password' && (
            <>
              <Text style={styles.title}>Set a new password</Text>
              <Text style={styles.subtitle}>
                Choose a new password for{'\n'}
                <Text style={styles.emailText}>{email}</Text>
              </Text>

              <View style={styles.otpContainer}>
                <FormField
                  title="New Password"
                  value={password}
                  handleChangeText={setPassword}
                  secureTextEntry
                />
              </View>

              <View style={styles.otpContainer}>
                <FormField
                  title="Confirm New Password"
                  value={confirmPassword}
                  handleChangeText={setConfirmPassword}
                  secureTextEntry
                />
              </View>

              <CustomButton
                title="Save Password"
                handlePress={saveNewPassword}
                containerStyles={styles.button}
                isLoading={isSubmitting}
              />
            </>
          )}

          <TouchableOpacity style={styles.resendButton} onPress={() => router.replace("/(auth)/sign-in")}>
            <Text style={styles.footerText}>Back to sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default ForgotPassword;
