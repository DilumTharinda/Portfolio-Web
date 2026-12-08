import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Download, Terminal } from "lucide-react";

export function DatabaseTab({ onDownload, isPending }: { onDownload: () => void; isPending: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Database Backup & Restore</CardTitle>
        <CardDescription>
          Download a complete JSON backup of all portfolio data before migrating databases.
          Includes users, projects, certificates, blog posts, comments, contact messages,
          profile settings, and skills.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <Button
              onClick={() => onDownload()}
              disabled={isPending}
              className="w-full flex items-center justify-center gap-2"
              variant="default"
            >
              <Download className="w-4 h-4" />
              {isPending ? "Preparing Backup..." : "Download Full Backup (JSON)"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Exports all database tables to a single .json file. Use this before migrating
              to Supabase or any other database provider.
            </p>
            <div className="mt-4 p-3 rounded bg-muted border border-border/50">
              <div className="text-xs font-mono text-muted-foreground mb-1">Backup contents:</div>
              <div className="text-xs text-muted-foreground space-y-1">
                <div>• Users</div>
                <div>• Projects</div>
                <div>• Certificates</div>
                <div>• Blog Posts</div>
                <div>• Blog Comments</div>
                <div>• Contact Messages</div>
                <div>• Profile Settings</div>
                <div>• Skills</div>
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Restore from Backup File (CLI)</Label>
              <p className="text-xs text-muted-foreground">
                Restoring a full database backup is intentionally handled via the CLI migration
                script so production data cannot be overwritten accidentally from the browser.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-border bg-muted/60 font-mono text-xs text-foreground">
              <Terminal className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
              <code className="break-all">
                DATABASE_URL="..." node scripts/migrate-to-supabase.mjs portfolio-backup-YYYY-MM-DD.json
              </code>
            </div>
            <p className="text-xs text-muted-foreground">
              Always take a fresh backup before running a restore. Only use backups exported from
              this admin panel.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
