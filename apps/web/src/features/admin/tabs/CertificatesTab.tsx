import { useState } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";

export function CertificatesTab({
  certificates,
  refetchCertificates,
}: {
  certificates: RouterOutputs["portfolio"]["getCertificates"];
  refetchCertificates: () => unknown;
}) {
  // Certificate form state
  const [certId, setCertId] = useState<number | undefined>();
  const [certTitle, setCertTitle] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certIssueDate, setCertIssueDate] = useState("");
  const [certExpiryDate, setCertExpiryDate] = useState("");
  const [certCredentialId, setCertCredentialId] = useState("");
  const [certVerificationUrl, setCertVerificationUrl] = useState("");
  const [certBadgeUrl, setCertBadgeUrl] = useState("");
  const [certCategory, setCertCategory] = useState<"DevOps" | "IoT" | "Full Stack" | "General">("DevOps");

  const resetCertForm = () => {
    setCertId(undefined);
    setCertTitle("");
    setCertIssuer("");
    setCertIssueDate("");
    setCertExpiryDate("");
    setCertCredentialId("");
    setCertVerificationUrl("");
    setCertBadgeUrl("");
    setCertCategory("DevOps");
  };

  const upsertCertificate = trpc.portfolio.upsertCertificate.useMutation({
    onSuccess: () => {
      toast.success("Certificate saved successfully");
      refetchCertificates();
      resetCertForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteCertificate = trpc.portfolio.deleteCertificate.useMutation({
    onSuccess: () => {
      toast.success("Certificate deleted");
      refetchCertificates();
    },
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>{certId ? "Edit Certificate" : "Add Certificate"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => {
            e.preventDefault();
            upsertCertificate.mutate({
              id: certId,
              title: certTitle,
              issuer: certIssuer,
              issueDate: certIssueDate,
              expiryDate: certExpiryDate || undefined,
              credentialId: certCredentialId || undefined,
              verificationUrl: certVerificationUrl || undefined,
              badgeUrl: certBadgeUrl || undefined,
              category: certCategory,
            });
          }} className="space-y-4">
            <div className="space-y-2">
              <Label>Certificate Title</Label>
              <Input value={certTitle} onChange={e => setCertTitle(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Issuer</Label>
              <Input value={certIssuer} onChange={e => setCertIssuer(e.target.value)} placeholder="AWS, Linux Foundation, etc." required />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={certCategory} onValueChange={(val: any) => setCertCategory(val)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="DevOps">DevOps</SelectItem>
                  <SelectItem value="IoT">IoT</SelectItem>
                  <SelectItem value="Full Stack">Full Stack</SelectItem>
                  <SelectItem value="General">General</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>Issue Date</Label>
                <Input value={certIssueDate} onChange={e => setCertIssueDate(e.target.value)} placeholder="Jan 2025" required />
              </div>
              <div className="space-y-2">
                <Label>Expiry Date (Opt)</Label>
                <Input value={certExpiryDate} onChange={e => setCertExpiryDate(e.target.value)} placeholder="No Expiry" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Credential ID</Label>
              <Input value={certCredentialId} onChange={e => setCertCredentialId(e.target.value)} placeholder="AWS-123456" />
            </div>
            <div className="space-y-2">
              <Label>Verification URL</Label>
              <Input value={certVerificationUrl} onChange={e => setCertVerificationUrl(e.target.value)} placeholder="https://aws.amazon.com/verify..." />
            </div>
            <div className="space-y-2">
              <Label>Certificate Image or PDF (Optional)</Label>
              <MediaUploadInput value={certBadgeUrl} onChange={setCertBadgeUrl} folder="certificates" accept="image/*,application/pdf" placeholder="https://..." />
            </div>

            <div className="flex gap-2 pt-2">
              <Button type="submit" className="flex-1">{certId ? "Update" : "Add"}</Button>
              {certId && <Button type="button" variant="outline" onClick={resetCertForm}>Cancel</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Existing Certificates</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {certificates.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                <div>
                  <span className="font-bold">{c.title}</span>
                  <p className="text-xs text-muted-foreground mt-0.5">{c.issuer} · Issued: {c.issueDate}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => {
                    setCertId(c.id);
                    setCertTitle(c.title);
                    setCertIssuer(c.issuer);
                    setCertIssueDate(c.issueDate);
                    setCertExpiryDate(c.expiryDate || "");
                    setCertCredentialId(c.credentialId || "");
                    setCertVerificationUrl(c.verificationUrl || "");
                    setCertBadgeUrl(c.badgeUrl || "");
                    setCertCategory((c.category === "Cloud" ? "DevOps" : c.category) as any);
                  }}>Edit</Button>
                  <Button size="sm" variant="destructive" onClick={() => deleteCertificate.mutate({ id: c.id })}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
