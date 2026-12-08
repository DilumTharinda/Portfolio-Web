import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RouterOutputs } from "@/lib/trpc";

export function MessagesTab({ messages }: { messages: RouterOutputs["portfolio"]["getContactMessages"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Contact Form Messages</CardTitle>
        <CardDescription>Messages submitted by visitors through your contact form.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {messages.length === 0 ? (
            <p className="text-muted-foreground text-sm">No messages received yet.</p>
          ) : (
            messages.map((m: any) => (
              <div key={m.id} className="p-4 border border-border rounded-lg bg-card space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-base">{m.subject}</span>
                  <span className="text-xs font-mono text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  From: <strong className="text-foreground">{m.name}</strong> (&lt;{m.email}&gt;)
                </div>
                <p className="text-sm mt-2 pt-2 border-t border-border/50 whitespace-pre-wrap">{m.message}</p>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
