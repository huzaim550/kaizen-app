// React hooks for state management and side effects
import { useEffect } from "react";

// Expo Router for navigation
import { router } from "expo-router";

// Safe area wrapper to handle device-specific screen boundaries
import { SafeAreaView } from "react-native-safe-area-context";

// React Native core components for UI rendering
import { View, Text } from "react-native";

// Custom components
import { CustomButton } from "../../components";

// Material Community Icons for visual elements
import { MaterialCommunityIcons } from '@expo/vector-icons';

// Application color constants for consistent theming
import Colors from "../../constants/Colors";

// Component-specific styles
import { styles } from "../../styles/verify-otp.styles";

/**
 * VerifyOTP Component - DEPRECATED
 * 
 * This screen is no longer used in the new password-based authentication system.
 * It's kept for reference and backward compatibility.
 * 
 * ── OTP Authentication System (Commented Out) ──────────────────
 * Original OTP verification screen. See the full implementation below
 * in the commented section for reference.
 */
const VerifyOTP = () => {
  useEffect(() => {
    // Redirect to sign-up since OTP flow is deprecated
    router.replace("/(auth)/sign-up");
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.contentContainer}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons 
            name="information" 
            size={60} 
            color={Colors.dark.buttonBackground} 
          />
        </View>
        
        <Text style={styles.title}>Authentication Updated</Text>
        
        <Text style={styles.subtitle}>
          The app now uses email/password authentication.{'\n'}
          You will be redirected to the sign-up screen.
        </Text>

        <CustomButton
          title="Go to Sign Up"
          handlePress={() => router.replace("/(auth)/sign-up")}
          containerStyles={styles.button}
        />
      </View>
    </SafeAreaView>
  );
};

export default VerifyOTP;

/*
 * ── ORIGINAL OTP VERIFICATION CODE (COMMENTED OUT) ─────────────
 * Full original implementation kept for reference and potential restoration.
 * This code handles email verification through OTP process.

import { useEffect, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, TouchableOpacity } from "react-native";
import { router } from "expo-router";
import { CustomButton } from "../../components";
import { showErrorAlert, showSuccessAlert } from "../../components/CustomAlert";
import Colors from "../../constants/Colors";
import { useGlobalContext } from "../../context/GlobalProvider";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import OTPInput from "../../components/OTPInput";
import { styles } from "../../styles/verify-otp.styles";

const VerifyOTP = () => {
  const { otpInfo, verifyOTP, sendOTP, loading } = useGlobalContext();
  const [otp, setOtp] = useState("");
  const [timeLeft, setTimeLeft] = useState(600);
  const [isResending, setIsResending] = useState(false);
  const [hasValidInfo, setHasValidInfo] = useState(false);

  useEffect(() => {
    if (!otpInfo?.email) {
      setHasValidInfo(false);
      return;
    }
    
    setHasValidInfo(true);

    const now = new Date();
    const expiresAt = new Date(otpInfo.expiresAt);
    const diff = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
    
    if (diff <= 0) {
      showErrorAlert("OTP Expired", "Please request a new verification code.");
      return;
    }
    
    setTimeLeft(diff);
    
    const timer = setInterval(() => {
      setTimeLeft((prevTime) => {
        if (prevTime <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prevTime - 1;
      });
    }, 1000);
    
    return () => clearInterval(timer);
  }, [otpInfo]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleVerify = async () => {
    if (otp.length !== 6) {
      showErrorAlert("Error", "Please enter a valid 6-digit verification code");
      return;
    }

    try {
      await verifyOTP(otp);
      router.replace("/(tabs)/explore");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid verification code";
      showErrorAlert("Verification Failed", message);
    }
  };

  const handleResend = async () => {
    if (!otpInfo?.email) {
      showErrorAlert("Error", "Cannot resend OTP without email information.");
      return;
    }
    
    setIsResending(true);
    try {
      await sendOTP(otpInfo.email);
      showSuccessAlert("Code Sent", "A new verification code has been sent to your email.");
      setOtp("");
      setHasValidInfo(true);
    } catch (error) {
      const message = error instanceof Error 
        ? error.message 
        : "Failed to send a new verification code";
      showErrorAlert("Error", message);
    } finally {
      setIsResending(false);
    }
  };
  
  const handleBackToSignUp = () => {
    router.replace("/(auth)/sign-up");
  };

  if (!hasValidInfo) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.contentContainer}>
          <View style={styles.iconContainer}>
            <MaterialCommunityIcons 
              name="email-alert" 
              size={60} 
              color={Colors.dark.buttonBackground} 
            />
          </View>
          
          <Text style={styles.title}>Verification Required</Text>
          
          <Text style={styles.subtitle}>
            We couldn't find your verification information.{'\n'}
            Please try signing up again or request a new code.
          </Text>

          <CustomButton
            title="Back to Sign Up"
            handlePress={handleBackToSignUp}
            containerStyles={styles.button}
          />
          
          {otpInfo?.email && (
            <TouchableOpacity 
              style={styles.resendButton}
              onPress={handleResend}
              disabled={isResending}
            >
              <Text style={styles.resendText}>
                {isResending ? "Sending..." : "Request New Code"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.contentContainer}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons 
            name="email-check" 
            size={60} 
            color={Colors.dark.buttonBackground} 
          />
        </View>
        
        <Text style={styles.title}>Email Verification</Text>
        
        <Text style={styles.subtitle}>
          Enter the 6-digit code sent to{'\n'}
          <Text style={styles.emailText}>{otpInfo?.email || 'your email'}</Text>
        </Text>

        <View style={styles.otpContainer}>
          <OTPInput length={6} value={otp} onChange={setOtp} />
        </View>

        <View style={styles.timerContainer}>
          <MaterialCommunityIcons 
            name="clock-outline" 
            size={18} 
            color={timeLeft < 60 ? Colors.dark.buttonBackground : Colors.dark.secondaryText} 
          />
          <Text style={[
            styles.timerText, 
            timeLeft < 60 && styles.timerWarning
          ]}>
            {formatTime(timeLeft)}
          </Text>
        </View>

        <CustomButton
          title="Verify"
          handlePress={handleVerify}
          containerStyles={styles.button}
          isLoading={loading}
        />

        <View style={styles.footer}>
          <Text style={styles.footerText}>Didn't receive code?</Text>
          <TouchableOpacity 
            onPress={handleResend} 
            disabled={isResending || timeLeft > 540}
          >
            <Text style={[
              styles.resendText, 
              (isResending || timeLeft > 540) && styles.resendDisabled
            ]}>
              Resend
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default VerifyOTP;
*/