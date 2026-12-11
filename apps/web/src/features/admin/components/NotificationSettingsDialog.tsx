import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import {
  Mail,
  MessageSquare,
  Send,
  Server,
  Settings,
  ShieldAlert,
} from "lucide-react";

export function getNotificationIcon(type: string) {
  switch (type) {
    case "comment":
      return MessageSquare;
    case "message":
      return Mail;
    case "security":
      return ShieldAlert;
    default:
      return Server;
  }
}

export function getNotificationTypeLabel(type: string) {
  switch (type) {
    case "comment":
      return "Comment";
    case "message":
      return "Message";
    case "security":
      return "Security";
    default:
      return "System";
  }
}

export function NotificationSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const settingsQuery = trpc.portfolio.getNotificationSettings.useQuery(undefined, {
    enabled: open,
  });

  const latestSettings = settingsQuery.data?.settings;
  const [alertEmail, setAlertEmail] = useState(() => latestSettings?.alertEmail ?? "");
  const [emailEnabled, setEmailEnabled] = useState(() => latestSettings?.emailEnabled ?? true);
  const [evMessage, setEvMessage] = useState(() => latestSettings?.events.message ?? true);
  const [evComment, setEvComment] = useState(() => latestSettings?.events.comment ?? true);
  const [evSecurity, setEvSecurity] = useState(() => latestSettings?.events.security ?? true);
  const [evSystem, setEvSystem] = useState(() => latestSettings?.events.system ?? false);

  const [syncedSettings, setSyncedSettings] = useState(latestSettings);
  if (latestSettings && latestSettings !== syncedSettings) {
    setSyncedSettings(latestSettings);
    setAlertEmail(latestSettings.alertEmail);
    setEmailEnabled(latestSettings.emailEnabled);
    setEvMessage(latestSettings.events.message);
    setEvComment(latestSettings.events.comment);
    setEvSecurity(latestSettings.events.security);
    setEvSystem(latestSettings.events.system);
  }

  const saveSettings = trpc.portfolio.updateNotificationSettings.useMutation({
    onSuccess: () => {
      toast.success("Notification alert settings saved");
      void settingsQuery.refetch();
      onOpenChange(false);
    },
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not save settings.")),
  });

  const sendTest = trpc.portfolio.sendTestNotificationEmail.useMutation({
    onSuccess: () => toast.success(`Test alert sent to ${alertEmail.trim()}`),
    onError: err => toast.error(getFriendlyErrorMessage(err, "Could not send test email.")),
  });

  const emailConfigured = settingsQuery.data?.emailConfigured ?? false;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveSettings.mutate({
      alertEmail: alertEmail.trim(),
      emailEnabled,
      events: {
        message: evMessage,
        comment: evComment,
        security: evSecurity,
        system: evSystem,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card text-card-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            <span>Email Alert Settings</span>
          </DialogTitle>
          <DialogDescription>
            Receive important portfolio alerts directly in your personal email inbox.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="font-semibold text-foreground">Email Delivery Status: </span>
            {emailConfigured ? (
              <span className="text-foreground">Connected</span>
            ) : (
              <span className="text-muted-foreground">
                Not connected yet (add <code className="font-mono">PORTFOLIO_SMTP_USER</code> or <code className="font-mono">RESEND_API_KEY</code>)
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alert-email" className="text-xs font-semibold">
              Personal Alert Email
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="alert-email"
                type="email"
                value={alertEmail}
                onChange={e => setAlertEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0 gap-1.5"
                disabled={!alertEmail.trim() || !emailConfigured || sendTest.isPending}
                onClick={() => sendTest.mutate({ email: alertEmail.trim() })}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sendTest.isPending ? "Sending..." : "Test"}</span>
              </Button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={e => setEmailEnabled(e.target.checked)}
              className="backup-checkbox"
            />
            <span>Enable personal email alerts</span>
          </label>

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Send Email For
            </p>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evMessage}
                disabled={!emailEnabled}
                onChange={e => setEvMessage(e.target.checked)}
                className="backup-checkbox"
              />
              <span>New Contact Messages</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evComment}
                disabled={!emailEnabled}
                onChange={e => setEvComment(e.target.checked)}
                className="backup-checkbox"
              />
              <span>New Blog Comments</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evSecurity}
                disabled={!emailEnabled}
                onChange={e => setEvSecurity(e.target.checked)}
                className="backup-checkbox"
              />
              <span>Security Alerts (Owner logins &amp; failed attempts)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={evSystem}
                disabled={!emailEnabled}
                onChange={e => setEvSystem(e.target.checked)}
                className="backup-checkbox"
              />
              <span>Backup &amp; System Events</span>
            </label>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveSettings.isPending}>
              {saveSettings.isPending ? "Saving..." : "Save Settings"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
