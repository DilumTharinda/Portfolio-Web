import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatRelativeTime } from "../utils/formatters";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Monitor,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  UserRound,
  XCircle,
} from "lucide-react";

function isMobileDeviceLabel(label: string): boolean {
  return /android|ios|iphone|ipad/i.test(label);
}

export function AccountSecurityTab() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  // Live auto-refresh every 5 seconds so active/inactive sessions update automatically
  const accountQuery = trpc.auth.getAccountSecurity.useQuery(undefined, {
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
  });
  const data = accountQuery.data;

  // Owner Account details + Email OTP confirmation
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [emailChallengeId, setEmailChallengeId] = useState<string | null>(null);
  const [emailMaskedTarget, setEmailMaskedTarget] = useState("");
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [detailsInitialized, setDetailsInitialized] = useState(false);

  // 2FA toggle confirmation
  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [pendingTwoFactorState, setPendingTwoFactorState] = useState<boolean | null>(null);

  // Change Password + 6-Digit Email OTP Confirmation
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwChallengeId, setPwChallengeId] = useState<string | null>(null);
  const [pwMaskedEmail, setPwMaskedEmail] = useState("");
  const [pwOtpCode, setPwOtpCode] = useState("");

  useEffect(() => {
    if (!data || detailsInitialized) return;
    setName(data.name);
    setEmail(data.email);
    setOtpEmail(data.otpEmail);
    setDetailsInitialized(true);
  }, [data, detailsInitialized]);

  const requestEmailOtp = trpc.auth.requestEmailChangeOtp.useMutation({
    onSuccess: res => {
      setEmailChallengeId(res.challengeId);
      setEmailMaskedTarget(res.maskedEmail);
      setEmailOtpCode("");
      toast.success(`Verification code sent to ${res.maskedEmail}.`);
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not send verification code.")),
  });

  const updateAccount = trpc.auth.updateAccountDetails.useMutation({
    onSuccess: res => {
      toast.success("Owner account details updated.");
      setEmailChangePassword("");
      setEmailChallengeId(null);
      setEmailMaskedTarget("");
      setEmailOtpCode("");
      if (res.user) utils.auth.me.setData(undefined, res.user);
      void accountQuery.refetch();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not update account details.")),
  });

  const requestPasswordOtp = trpc.auth.requestPasswordChangeOtp.useMutation({
    onSuccess: res => {
      setPwChallengeId(res.challengeId);
      setPwMaskedEmail(res.maskedEmail);
      setPwOtpCode("");
      toast.success(`Verification code sent to ${res.maskedEmail}.`);
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not send verification code.")),
  });

  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Password updated. All other sessions have been signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwChallengeId(null);
      setPwMaskedEmail("");
      setPwOtpCode("");
      void accountQuery.refetch();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Invalid or expired verification code.")),
  });

  const updateTwoFactor = trpc.auth.updateTwoFactor.useMutation({
    onSuccess: res => {
      toast.success(res.twoFactorEnabled ? "Email OTP 2FA enabled." : "Email OTP 2FA disabled.");
      setTwoFactorPassword("");
      setPendingTwoFactorState(null);
      void accountQuery.refetch();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not update 2FA setting.")),
  });

  const revokeOneSession = trpc.auth.revokeSession.useMutation({
    onSuccess: res => {
      if (res.signedOutCurrent) {
        utils.auth.me.setData(undefined, null);
        toast.success("Current session signed out.");
        setLocation("/login");
        return;
      }
      toast.success("Session revoked immediately.");
      void accountQuery.refetch();
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not revoke session.")),
  });

  const revokeSessions = trpc.auth.revokeAllSessions.useMutation({
    onSuccess: (_res, vars) => {
      if (vars?.keepCurrentSession === false) {
        utils.auth.me.setData(undefined, null);
        toast.success("Signed out from all devices.");
        setLocation("/login");
      } else {
        toast.success("All other sessions and trusted devices have been revoked.");
        void accountQuery.refetch();
      }
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not revoke sessions.")),
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
      toast.success("Signed out.");
      setLocation("/login");
    },
  });

  const emailChanged = Boolean(data && email.trim().toLowerCase() !== data.email.trim().toLowerCase());
  const otpEmailChanged = Boolean(data && otpEmail.trim().toLowerCase() !== (data.otpEmail || "").trim().toLowerCase());
  const sensitiveEmailChanged = emailChanged || otpEmailChanged;
  const sessions = data?.sessions ?? [];
  const activeSessionsCount = sessions.filter(s => s.status === "active").length;

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (sensitiveEmailChanged) {
      if (!emailChangePassword) {
        toast.error("Enter your current password to update email settings.");
        return;
      }
      requestEmailOtp.mutate({
        email: email.trim(),
        otpEmail: otpEmail.trim(),
        currentPassword: emailChangePassword,
      });
      return;
    }
    updateAccount.mutate({
      name: name.trim(),
      email: email.trim(),
      otpEmail: otpEmail.trim(),
    });
  };

  const handleConfirmEmailChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailChallengeId) return;
    const cleaned = emailOtpCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      toast.error("Enter the 6-digit verification code.");
      return;
    }
    updateAccount.mutate({
      name: name.trim(),
      email: email.trim(),
      otpEmail: otpEmail.trim(),
      currentPassword: emailChangePassword,
      challengeId: emailChallengeId,
      code: cleaned,
    });
  };

  const handleRequestPasswordOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    requestPasswordOtp.mutate({ currentPassword, newPassword });
  };

  const handleConfirmPasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwChallengeId) return;
    const cleaned = pwOtpCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      toast.error("Enter the 6-digit verification code.");
      return;
    }
    changePassword.mutate({
      currentPassword,
      newPassword,
      challengeId: pwChallengeId,
      code: cleaned,
    });
  };

  const handleConfirmTwoFactor = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingTwoFactorState === null) return;
    updateTwoFactor.mutate({
      enabled: pendingTwoFactorState,
      currentPassword: twoFactorPassword,
    });
  };

  return (
    <div className="backup-page space-y-4">
      {/* HERO HEADER */}
      <div className="backup-hero-header">
        <div className="backup-hero-title">
          <span className="backup-hero-icon">
            <Shield />
          </span>
          <div className="min-w-0">
            <h2>Account &amp; Security</h2>
            <p>Manage your owner credentials, 6-digit Email OTP verification, and live device sessions.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] px-3 py-1.5 text-[0.76rem] font-medium text-[var(--backup-text)]">
            {data?.twoFactorEnabled ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>2FA Active</span>
              </>
            ) : (
              <>
                <ShieldOff className="h-3.5 w-3.5 text-[var(--backup-muted)]" />
                <span>2FA Disabled</span>
              </>
            )}
          </span>
          <Button
            type="button"
            variant="outline"
            className="backup-outline-btn h-8 gap-1.5 px-3 text-[0.78rem]"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      </div>

      {accountQuery.isLoading ? (
        <div className="backup-panel flex items-center justify-center p-12 text-[0.82rem] text-[var(--backup-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading account security...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* LEFT COLUMN: Owner Account + 2FA Email OTP */}
          <div className="space-y-4 xl:col-span-6">
            {/* OWNER CREDENTIALS CARD */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex items-center gap-2.5 border-b border-[var(--backup-line)] pb-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <UserRound className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Owner Account</h3>
                  <p className="text-[0.74rem] text-[var(--backup-muted)]">
                    Stored securely in the protected users table (excluded from backups).
                  </p>
                </div>
              </div>

              {emailChallengeId ? (
                <form onSubmit={handleConfirmEmailChange} className="space-y-3.5">
                  <div className="rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3 text-[0.76rem] text-[var(--backup-muted)]">
                    Enter the 6-digit verification code sent to{" "}
                    <strong className="text-[var(--backup-text)]">{emailMaskedTarget}</strong> to confirm your email change.
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email-otp-code" className="text-[0.78rem]">6-Digit Verification Code</Label>
                    <Input
                      id="email-otp-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtpCode}
                      onChange={e => setEmailOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      autoFocus
                      required
                      disabled={updateAccount.isPending}
                      className="h-11 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-center font-mono text-lg font-bold tracking-[0.4em]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={updateAccount.isPending}
                      onClick={() => {
                        setEmailChallengeId(null);
                        setEmailOtpCode("");
                      }}
                      className="backup-outline-btn h-8 px-3 text-[0.76rem]"
                    >
                      Cancel
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={requestEmailOtp.isPending || updateAccount.isPending}
                        onClick={() =>
                          requestEmailOtp.mutate({
                            email: email.trim(),
                            otpEmail: otpEmail.trim(),
                            currentPassword: emailChangePassword,
                          })
                        }
                        className="backup-outline-btn h-8 px-3 text-[0.76rem]"
                      >
                        {requestEmailOtp.isPending ? "Sending..." : "Resend Code"}
                      </Button>
                      <Button
                        type="submit"
                        disabled={updateAccount.isPending || emailOtpCode.length !== 6}
                        className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                      >
                        {updateAccount.isPending ? "Confirming..." : "Confirm & Save Email"}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSaveAccount} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="acct-name" className="text-[0.78rem]">Display Name</Label>
                    <Input
                      id="acct-name"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      required
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-email" className="text-[0.78rem]">Login Email</Label>
                    <Input
                      id="acct-email"
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-otp-email" className="text-[0.78rem]">
                      Separate OTP Delivery Email <span className="text-[var(--backup-muted)]">(optional)</span>
                    </Label>
                    <Input
                      id="acct-otp-email"
                      type="email"
                      value={otpEmail}
                      onChange={e => setOtpEmail(e.target.value)}
                      placeholder={`Defaults to ${email || "your login email"}`}
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                    <p className="text-[0.72rem] text-[var(--backup-muted)]">
                      6-digit login &amp; security codes will be sent to{" "}
                      <strong className="text-[var(--backup-text)]">{otpEmail.trim() || email.trim() || "your login email"}</strong>.
                    </p>
                  </div>

                  {sensitiveEmailChanged && (
                    <div className="space-y-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3">
                      <Label htmlFor="acct-email-pass" className="text-[0.76rem]">
                        Confirm Current Password (6-digit Email OTP will be sent to verify)
                      </Label>
                      <Input
                        id="acct-email-pass"
                        type="password"
                        value={emailChangePassword}
                        onChange={e => setEmailChangePassword(e.target.value)}
                        placeholder="Enter current password"
                        required
                        className="h-9 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.82rem]"
                      />
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <Button
                      type="submit"
                      disabled={updateAccount.isPending || requestEmailOtp.isPending}
                      className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                    >
                      {requestEmailOtp.isPending
                        ? "Sending Code..."
                        : updateAccount.isPending
                          ? "Saving..."
                          : sensitiveEmailChanged
                            ? "Send Verification Code"
                            : "Save Account Details"}
                    </Button>
                  </div>
                </form>
              )}
            </section>

            {/* TWO-FACTOR AUTHENTICATION CARD */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--backup-line)] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">
                      Email OTP Two-Factor Authentication
                    </h3>
                    <p className="text-[0.74rem] text-[var(--backup-muted)]">
                      Require a 6-digit email verification code on untrusted devices.
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[var(--backup-text)]">
                  {data?.twoFactorEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              {!data?.emailConfigured && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3 text-[0.76rem] text-[var(--backup-muted)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--backup-text)]" />
                  <span>
                    Configure portfolio email credentials so OTP verification emails can be delivered.
                  </span>
                </div>
              )}

              <div className="space-y-3 text-[0.78rem]">
                <div className="flex items-center justify-between rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--backup-text)]">OTP Delivery Address</p>
                    <p className="truncate text-[0.74rem] text-[var(--backup-muted)]">
                      {data?.effectiveOtpEmail || "Not set"}
                    </p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--backup-text)]" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    className="backup-outline-btn h-8 px-3 text-[0.78rem]"
                    onClick={() => {
                      setPendingTwoFactorState(!data?.twoFactorEnabled);
                      setTwoFactorPassword("");
                    }}
                  >
                    {data?.twoFactorEnabled ? "Disable Email OTP" : "Enable Email OTP"}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="backup-outline-btn h-8 gap-1.5 px-3 text-[0.78rem]"
                    disabled={revokeSessions.isPending}
                    onClick={() => revokeSessions.mutate({ keepCurrentSession: true })}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Revoke 7-Day Trusted Devices</span>
                  </Button>
                </div>

                {pendingTwoFactorState !== null && (
                  <form
                    onSubmit={handleConfirmTwoFactor}
                    className="space-y-2.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3"
                  >
                    <Label htmlFor="tfa-pass" className="text-[0.76rem]">
                      Enter your current password to {pendingTwoFactorState ? "enable" : "disable"} Email OTP 2FA:
                    </Label>
                    <Input
                      id="tfa-pass"
                      type="password"
                      value={twoFactorPassword}
                      onChange={e => setTwoFactorPassword(e.target.value)}
                      placeholder="Current password"
                      required
                      autoFocus
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-surface)] text-[0.82rem]"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="backup-outline-btn h-8 px-3 text-[0.76rem]"
                        onClick={() => setPendingTwoFactorState(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={updateTwoFactor.isPending}
                        className="backup-primary-btn h-8 px-3 text-[0.76rem]"
                      >
                        {updateTwoFactor.isPending ? "Updating..." : "Confirm"}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Change Password + Live Sessions & Devices */}
          <div className="space-y-4 xl:col-span-6">
            {/* CHANGE PASSWORD CARD (WITH 6-DIGIT EMAIL OTP CONFIRMATION) */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex items-center gap-2.5 border-b border-[var(--backup-line)] pb-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Change Password</h3>
                  <p className="text-[0.74rem] text-[var(--backup-muted)]">
                    Requires 6-digit Email OTP confirmation. Signs out all other devices on change.
                  </p>
                </div>
              </div>

              {pwChallengeId ? (
                <form onSubmit={handleConfirmPasswordChange} className="space-y-3.5">
                  <div className="rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3 text-[0.76rem] text-[var(--backup-muted)]">
                    Enter the 6-digit verification code sent to{" "}
                    <strong className="text-[var(--backup-text)]">{pwMaskedEmail}</strong> to confirm your password change.
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pw-otp-code" className="text-[0.78rem]">6-Digit Verification Code</Label>
                    <Input
                      id="pw-otp-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={pwOtpCode}
                      onChange={e => setPwOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      autoFocus
                      required
                      disabled={changePassword.isPending}
                      className="h-11 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-center font-mono text-lg font-bold tracking-[0.4em]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={changePassword.isPending}
                      onClick={() => {
                        setPwChallengeId(null);
                        setPwOtpCode("");
                      }}
                      className="backup-outline-btn h-8 px-3 text-[0.76rem]"
                    >
                      Cancel
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={requestPasswordOtp.isPending || changePassword.isPending}
                        onClick={() => requestPasswordOtp.mutate({ currentPassword, newPassword })}
                        className="backup-outline-btn h-8 px-3 text-[0.76rem]"
                      >
                        {requestPasswordOtp.isPending ? "Sending..." : "Resend Code"}
                      </Button>
                      <Button
                        type="submit"
                        disabled={changePassword.isPending || pwOtpCode.length !== 6}
                        className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                      >
                        {changePassword.isPending ? "Confirming..." : "Confirm Password Change"}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRequestPasswordOtp} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="cur-pass" className="text-[0.78rem]">Current Password</Label>
                    <Input
                      id="cur-pass"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={e => setCurrentPassword(e.target.value)}
                      required
                      disabled={requestPasswordOtp.isPending}
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-pass" className="text-[0.78rem]">New Password (min 8 characters)</Label>
                    <Input
                      id="new-pass"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      required
                      minLength={8}
                      disabled={requestPasswordOtp.isPending}
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-pass" className="text-[0.78rem]">Confirm New Password</Label>
                    <Input
                      id="confirm-pass"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      required
                      minLength={8}
                      disabled={requestPasswordOtp.isPending}
                      className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                    />
                  </div>
                  <div className="flex justify-end pt-1">
                    <Button
                      type="submit"
                      disabled={requestPasswordOtp.isPending}
                      className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                    >
                      {requestPasswordOtp.isPending ? "Sending Code..." : "Send Verification Code"}
                    </Button>
                  </div>
                </form>
              )}
            </section>

            {/* LIVE ACTIVE & INACTIVE SESSIONS CARD */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--backup-line)] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Sessions &amp; Devices</h3>
                    <p className="text-[0.74rem] text-[var(--backup-muted)]">
                      Live list of active and previous admin logins. Revoke any session instantly.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--backup-line)] bg-[var(--backup-soft)] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[var(--backup-text)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {activeSessionsCount} Active · Live
                </span>
              </div>

              <div className="space-y-3 text-[0.78rem]">
                <div className="flex items-center justify-between rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-3.5 py-2">
                  <span className="text-[var(--backup-muted)]">This Browser Trusted (7 Days)</span>
                  <span className="font-semibold text-[var(--backup-text)]">
                    {data?.hasTrustedDevice ? "Yes" : "No"}
                  </span>
                </div>

                {/* Live Sessions List */}
                <div className="backup-scroll max-h-[290px] space-y-2 overflow-y-auto pr-1">
                  {sessions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--backup-line)] p-5 text-center text-[0.76rem] text-[var(--backup-muted)]">
                      Sign out and sign back in to start tracking device sessions here.
                    </div>
                  ) : (
                    sessions.map(session => {
                      const isMobile = isMobileDeviceLabel(session.deviceLabel);
                      const isActive = session.status === "active";
                      return (
                        <div
                          key={session.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                            isActive
                              ? "border-[var(--backup-line)] bg-[var(--backup-soft)]/60"
                              : "border-[var(--backup-line)]/70 bg-[var(--backup-surface)] opacity-70"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-surface)] text-[var(--backup-text)]">
                              {isMobile ? <Smartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-semibold text-[var(--backup-text)]">
                                  {session.deviceLabel}
                                </span>
                                {session.isCurrent && (
                                  <span className="rounded-full bg-[var(--backup-primary-bg)] px-2 py-0.5 text-[0.64rem] font-semibold text-[var(--backup-primary-fg)]">
                                    Current
                                  </span>
                                )}
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[0.64rem] font-medium ${
                                    isActive
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                      : "border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-muted)]"
                                  }`}
                                >
                                  {isActive ? "Active" : "Inactive"}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[0.71rem] text-[var(--backup-muted)]">
                                {session.ipAddress} ·{" "}
                                {isActive
                                  ? `Active ${formatRelativeTime(session.lastSeenAt)}`
                                  : `Ended ${formatRelativeTime(session.revokedAt || session.lastSeenAt)}`}
                              </p>
                            </div>
                          </div>

                          {isActive && !session.isCurrent && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={revokeOneSession.isPending}
                              onClick={() => revokeOneSession.mutate({ sessionId: session.id })}
                              className="backup-outline-btn h-7 shrink-0 gap-1 px-2.5 text-[0.72rem] hover:text-destructive"
                              title="Sign out this device"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </Button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="backup-outline-btn h-8 px-3 text-[0.78rem]"
                    disabled={revokeSessions.isPending}
                    onClick={() => revokeSessions.mutate({ keepCurrentSession: true })}
                  >
                    Sign Out Other Devices
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-8 gap-1.5 px-3 text-[0.78rem]"
                    disabled={revokeSessions.isPending}
                    onClick={() => revokeSessions.mutate({ keepCurrentSession: false })}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out Everywhere</span>
                  </Button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
