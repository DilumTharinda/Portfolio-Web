import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useTheme } from "@/contexts/ThemeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { toast } from "sonner";

type LoginView = "signin" | "otp" | "forgot_request" | "forgot_confirm";

export default function Login() {
  const [, setLocation] = useLocation();
  const { theme, toggleTheme } = useTheme();
  const utils = trpc.useUtils();

  const authState = trpc.auth.getAuthState.useQuery(undefined, {
    staleTime: 10_000,
    retry: 1,
  });

  const [view, setView] = useState<LoginView>("signin");

  // First-run owner setup fields
  const [setupName, setSetupName] = useState("");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupConfirm, setSetupConfirm] = useState("");

  // Sign-in fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // OTP verification fields
  const [challengeId, setChallengeId] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Password reset fields
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const finishLogin = (user: Parameters<typeof utils.auth.me.setData>[1]) => {
    if (user) {
      utils.auth.me.setData(undefined, user);
    } else {
      void utils.auth.me.invalidate();
    }
    setLocation("/admin/dashboard");
  };

  const setupMutation = trpc.auth.setupFirstAdmin.useMutation({
    onSuccess: data => {
      toast.success("Owner account created! Welcome to Portfolio Admin.");
      finishLogin(data.user);
    },
    onError: err => toast.error(err.message || "Could not create owner account"),
  });

  const loginMutation = trpc.auth.loginWithPassword.useMutation({
    onSuccess: data => {
      if (data.status === "otp_required") {
        setChallengeId(data.challengeId);
        setMaskedEmail(data.maskedEmail);
        setOtpCode("");
        setResendCooldown(30);
        setView("otp");
        toast.success(`Verification code sent to ${data.maskedEmail}`);
        return;
      }
      toast.success("Signed in successfully");
      finishLogin(data.user);
    },
    onError: err => toast.error(err.message || "Invalid email or password"),
  });

  const verifyOtpMutation = trpc.auth.verifyLoginOtp.useMutation({
    onSuccess: data => {
      toast.success("Verification successful");
      finishLogin(data.user);
    },
    onError: err => toast.error(err.message || "Invalid verification code"),
  });

  const resendOtpMutation = trpc.auth.resendLoginOtp.useMutation({
    onSuccess: data => {
      setResendCooldown(30);
      toast.success(`New code sent to ${data.maskedEmail}`);
    },
    onError: err => toast.error(err.message || "Could not resend code"),
  });

  const requestResetMutation = trpc.auth.requestPasswordReset.useMutation({
    onSuccess: data => {
      toast.success(data.message);
      setResetCode("");
      setNewPassword("");
      setConfirmNewPassword("");
      setView("forgot_confirm");
    },
    onError: err => toast.error(err.message || "Could not send reset code"),
  });

  const confirmResetMutation = trpc.auth.confirmPasswordReset.useMutation({
    onSuccess: () => {
      toast.success("Password updated! Please sign in with your new password.");
      setEmail(resetEmail);
      setPassword("");
      setView("signin");
    },
    onError: err => toast.error(err.message || "Could not reset password"),
  });

  const handleSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (setupPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (setupPassword !== setupConfirm) {
      toast.error("Passwords do not match");
      return;
    }
    setupMutation.mutate({
      name: setupName.trim(),
      email: setupEmail.trim(),
      password: setupPassword,
    });
  };

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Enter both your email and password");
      return;
    }
    loginMutation.mutate({ email: email.trim(), password });
  };

  const handleVerifyOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      toast.error("Enter the 6-digit verification code");
      return;
    }
    verifyOtpMutation.mutate({
      challengeId,
      code: cleaned,
      trustDevice,
    });
  };

  const handleRequestResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      toast.error("Enter your owner login email");
      return;
    }
    requestResetMutation.mutate({ email: resetEmail.trim() });
  };

  const handleConfirmResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = resetCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      toast.error("Enter the 6-digit reset code");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match");
      return;
    }
    confirmResetMutation.mutate({
      email: resetEmail.trim(),
      code: cleaned,
      newPassword,
    });
  };

  const needsSetup = Boolean(authState.data?.needsSetup);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-10 text-zinc-950 transition-colors dark:bg-zinc-950 dark:text-zinc-50">
      {/* Top Bar Actions */}
      <div className="fixed inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-xs transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Portfolio</span>
        </Link>
        <button
          type="button"
          onClick={() => toggleTheme?.()}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 shadow-xs transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered Monochrome Card */}
      <div className="w-full max-w-[420px] rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl shadow-black/5 dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-black/40 sm:p-8">
        {/* Brand Badge */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
            {needsSetup ? (
              <Layers className="h-5 w-5" />
            ) : view === "otp" ? (
              <ShieldCheck className="h-5 w-5" />
            ) : view === "forgot_request" || view === "forgot_confirm" ? (
              <KeyRound className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            {authState.isLoading
              ? "Portfolio Admin"
              : needsSetup
                ? "Create Owner Account"
                : view === "otp"
                  ? "Two-Step Verification"
                  : view === "forgot_request" || view === "forgot_confirm"
                    ? "Reset Owner Password"
                    : "Admin Sign In"}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {authState.isLoading
              ? "Checking security status..."
              : needsSetup
                ? "One-time setup. This account will be the sole owner of your Portfolio Admin."
                : view === "otp"
                  ? `Enter the 6-digit security code sent to ${maskedEmail}`
                  : view === "forgot_request"
                    ? "Enter your owner login email to receive a 6-digit password reset code."
                    : view === "forgot_confirm"
                      ? `Enter the 6-digit code sent to your email and choose a new password.`
                      : "Sign in with your owner email and password."}
          </p>
        </div>

        {authState.isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
          </div>
        ) : needsSetup ? (
          /* STATE A: ONE-TIME FIRST-RUN OWNER SETUP */
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="setup-name" className="text-xs font-medium">Owner Name</Label>
              <Input
                id="setup-name"
                value={setupName}
                onChange={e => setSetupName(e.target.value)}
                placeholder="Dilum Tharinda"
                required
                autoFocus
                disabled={setupMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="setup-email" className="text-xs font-medium">Owner Login Email</Label>
              <Input
                id="setup-email"
                type="email"
                value={setupEmail}
                onChange={e => setSetupEmail(e.target.value)}
                placeholder="you@example.com"
                required
                disabled={setupMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="setup-password" className="text-xs font-medium">Password (min 8 characters)</Label>
              <div className="relative">
                <Input
                  id="setup-password"
                  type={showPassword ? "text" : "password"}
                  value={setupPassword}
                  onChange={e => setSetupPassword(e.target.value)}
                  placeholder="Create a strong password"
                  required
                  minLength={8}
                  disabled={setupMutation.isPending}
                  className="h-10 border-zinc-200 bg-zinc-50 pr-10 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="setup-confirm" className="text-xs font-medium">Confirm Password</Label>
              <Input
                id="setup-confirm"
                type={showPassword ? "text" : "password"}
                value={setupConfirm}
                onChange={e => setSetupConfirm(e.target.value)}
                placeholder="Re-enter password"
                required
                minLength={8}
                disabled={setupMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <Button
              type="submit"
              disabled={setupMutation.isPending}
              className="h-10 w-full bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {setupMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Owner Account...
                </>
              ) : (
                "Create Owner Account"
              )}
            </Button>
          </form>
        ) : view === "otp" ? (
          /* STATE C: 6-DIGIT EMAIL OTP VERIFICATION */
          <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="otp-code" className="text-xs font-medium">6-Digit Verification Code</Label>
              <Input
                id="otp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={e => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                autoFocus
                disabled={verifyOtpMutation.isPending}
                className="h-12 border-zinc-200 bg-zinc-50 text-center font-mono text-xl font-bold tracking-[0.45em] dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={trustDevice}
                onChange={e => setTrustDevice(e.target.checked)}
                disabled={verifyOtpMutation.isPending}
                className="h-4 w-4 rounded border-zinc-300 accent-zinc-950 dark:accent-white"
              />
              <span>Trust this device for 7 days (skip OTP on this browser)</span>
            </label>

            <Button
              type="submit"
              disabled={verifyOtpMutation.isPending || otpCode.length !== 6}
              className="h-10 w-full bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {verifyOtpMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Verify & Sign In"
              )}
            </Button>

            <div className="flex items-center justify-between pt-1 text-xs text-zinc-500 dark:text-zinc-400">
              <button
                type="button"
                onClick={() => setView("signin")}
                className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="h-3 w-3" /> Back to Sign In
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || resendOtpMutation.isPending}
                onClick={() => resendOtpMutation.mutate({ challengeId })}
                className="font-medium text-zinc-900 hover:underline disabled:opacity-40 dark:text-zinc-100"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        ) : view === "forgot_request" ? (
          /* STATE D1: FORGOT PASSWORD — REQUEST EMAIL OTP */
          <form onSubmit={handleRequestResetSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email" className="text-xs font-medium">Owner Login Email</Label>
              <Input
                id="reset-email"
                type="email"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoFocus
                disabled={requestResetMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <Button
              type="submit"
              disabled={requestResetMutation.isPending}
              className="h-10 w-full bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {requestResetMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending Reset Code...
                </>
              ) : (
                "Send 6-Digit Reset Code"
              )}
            </Button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setView("signin")}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="h-3 w-3" /> Back to Sign In
              </button>
            </div>
          </form>
        ) : view === "forgot_confirm" ? (
          /* STATE D2: FORGOT PASSWORD — CONFIRM OTP + NEW PASSWORD */
          <form onSubmit={handleConfirmResetSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-code" className="text-xs font-medium">6-Digit Reset Code</Label>
              <Input
                id="reset-code"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={e => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                autoFocus
                disabled={confirmResetMutation.isPending}
                className="h-11 border-zinc-200 bg-zinc-50 text-center font-mono text-lg font-bold tracking-[0.4em] dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-xs font-medium">New Password (min 8 characters)</Label>
              <Input
                id="new-password"
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                required
                minLength={8}
                disabled={confirmResetMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-new-password" className="text-xs font-medium">Confirm New Password</Label>
              <Input
                id="confirm-new-password"
                type={showPassword ? "text" : "password"}
                value={confirmNewPassword}
                onChange={e => setConfirmNewPassword(e.target.value)}
                placeholder="Re-enter new password"
                required
                minLength={8}
                disabled={confirmResetMutation.isPending}
                className="h-10 border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <Button
              type="submit"
              disabled={confirmResetMutation.isPending || resetCode.length !== 6}
              className="h-10 w-full bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {confirmResetMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Updating Password...
                </>
              ) : (
                "Reset Password"
              )}
            </Button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setView("signin")}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="h-3 w-3" /> Back to Sign In
              </button>
            </div>
          </form>
        ) : (
          /* STATE B: SIGN IN (EMAIL + PASSWORD) */
          <form onSubmit={handleSignInSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email" className="text-xs font-medium">Email</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoFocus
                  disabled={loginMutation.isPending}
                  className="h-10 border-zinc-200 bg-zinc-50 pl-9 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password" className="text-xs font-medium">Password</Label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setView("forgot_request");
                  }}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  disabled={loginMutation.isPending}
                  className="h-10 border-zinc-200 bg-zinc-50 pl-9 pr-10 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loginMutation.isPending}
              className="h-10 w-full bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                "Continue"
              )}
            </Button>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
        Protected with salted scrypt hashing &amp; 6-digit Email OTP verification
      </p>
    </div>
  );
}
