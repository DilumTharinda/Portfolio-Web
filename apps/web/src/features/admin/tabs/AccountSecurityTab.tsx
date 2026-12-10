import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  UserRound,
} from "lucide-react";

export function AccountSecurityTab() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const accountQuery = trpc.auth.getAccountSecurity.useQuery();
  const data = accountQuery.data;

  // Owner Account details
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [emailChangePassword, setEmailChangePassword] = useState("");

  // 2FA toggle confirmation
  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [pendingTwoFactorState, setPendingTwoFactorState] = useState<boolean | null>(null);

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setEmail(data.email);
    setOtpEmail(data.otpEmail);
  }, [data]);

  const updateAccount = trpc.auth.updateAccountDetails.useMutation({
    onSuccess: res => {
      toast.success("Owner account details updated");
      setEmailChangePassword("");
      if (res.user) utils.auth.me.setData(undefined, res.user);
      void accountQuery.refetch();
    },
    onError: err => toast.error(err.message || "Could not update account details"),
  });

  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Password updated. All other sessions have been signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      void accountQuery.refetch();
    },
    onError: err => toast.error(err.message || "Could not change password"),
  });

  const updateTwoFactor = trpc.auth.updateTwoFactor.useMutation({
    onSuccess: res => {
      toast.success(res.twoFactorEnabled ? "Email OTP 2FA enabled" : "Email OTP 2FA disabled");
      setTwoFactorPassword("");
      setPendingTwoFactorState(null);
      void accountQuery.refetch();
    },
    onError: err => toast.error(err.message || "Could not update 2FA setting"),
  });

  const revokeSessions = trpc.auth.revokeAllSessions.useMutation({
    onSuccess: (_res, vars) => {
      if (vars?.keepCurrentSession === false) {
        utils.auth.me.setData(undefined, null);
        toast.success("Signed out from all devices");
        setLocation("/login");
      } else {
        toast.success("All other sessions and 7-day trusted devices have been revoked");
        void accountQuery.refetch();
      }
    },
    onError: err => toast.error(err.message || "Could not revoke sessions"),
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
      toast.success("Signed out");
      setLocation("/login");
    },
  });

  const emailChanged = Boolean(data && email.trim().toLowerCase() !== data.email.trim().toLowerCase());

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (emailChanged && !emailChangePassword) {
      toast.error("Enter your current password to change your login email");
      return;
    }
    updateAccount.mutate({
      name: name.trim(),
      email: email.trim(),
      otpEmail: otpEmail.trim(),
      currentPassword: emailChangePassword || undefined,
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    changePassword.mutate({ currentPassword, newPassword });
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
            <p>Manage your owner login credentials, 6-digit Email OTP verification, and active sessions.</p>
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
                    Stored securely in the protected users table (never exported in backups).
                  </p>
                </div>
              </div>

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
                    6-digit login &amp; password reset codes will be sent to{" "}
                    <strong className="text-[var(--backup-text)]">{otpEmail.trim() || email.trim() || "your login email"}</strong>.
                  </p>
                </div>

                {emailChanged && (
                  <div className="space-y-1.5 rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] p-3">
                    <Label htmlFor="acct-email-pass" className="text-[0.76rem]">
                      Confirm Current Password to Change Login Email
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
                    disabled={updateAccount.isPending}
                    className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                  >
                    {updateAccount.isPending ? "Saving..." : "Save Account Details"}
                  </Button>
                </div>
              </form>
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
                    Configure <code>PORTFOLIO_SMTP_USER</code> and <code>PORTFOLIO_SMTP_PASS</code> so OTP verification emails can be delivered.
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

          {/* RIGHT COLUMN: Change Password + Active Sessions */}
          <div className="space-y-4 xl:col-span-6">
            {/* CHANGE PASSWORD CARD */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex items-center gap-2.5 border-b border-[var(--backup-line)] pb-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Change Password</h3>
                  <p className="text-[0.74rem] text-[var(--backup-muted)]">
                    Hashed with salted scrypt. Updating your password signs out all other devices.
                  </p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="cur-pass" className="text-[0.78rem]">Current Password</Label>
                  <Input
                    id="cur-pass"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    required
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
                    className="h-9 border-[var(--backup-line)] bg-[var(--backup-soft)]/50 text-[0.82rem]"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    disabled={changePassword.isPending}
                    className="backup-primary-btn h-8 px-4 text-[0.78rem]"
                  >
                    {changePassword.isPending ? "Updating..." : "Update Password"}
                  </Button>
                </div>
              </form>
            </section>

            {/* ACTIVE SESSIONS CARD */}
            <section className="backup-panel p-5">
              <div className="mb-4 flex items-center gap-2.5 border-b border-[var(--backup-line)] pb-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)] text-[var(--backup-text)]">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[var(--backup-text)]">Sessions &amp; Devices</h3>
                  <p className="text-[0.74rem] text-[var(--backup-muted)]">
                    Instantly revoke active sessions and trusted browsers if a device is lost.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-[0.78rem]">
                <div className="flex items-center justify-between rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-3.5 py-2.5">
                  <span className="text-[var(--backup-muted)]">Last Sign-In</span>
                  <span className="font-medium text-[var(--backup-text)]">
                    {data?.lastSignedIn ? new Date(data.lastSignedIn).toLocaleString() : "Just now"}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[var(--backup-line)] bg-[var(--backup-soft)]/50 px-3.5 py-2.5">
                  <span className="text-[var(--backup-muted)]">This Browser Trusted (7 Days)</span>
                  <span className="font-medium text-[var(--backup-text)]">
                    {data?.hasTrustedDevice ? "Yes" : "No"}
                  </span>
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
