import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Database, Download, Upload } from "lucide-react";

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
              <Label>Restore from Backup File</Label>
              <p className="text-xs text-muted-foreground">
                Upload a previously exported backup JSON file to restore data. Useful when
                restoring Supabase PostgreSQL data.
              </p>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-border rounded-xl">
              <Upload className="w-5 h-5 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">No file selected</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Restore will overwrite existing data. Only use with backups created from this
              admin panel.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
