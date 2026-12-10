import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExternalLink, Award, Eye, FileText } from "lucide-react";
import { normalizeBlogCategory } from "@shared/const";
import { getSafeHref } from "@/lib/safeUrl";
import type { RouterOutputs } from "@/lib/trpc";

type CertificateItem = RouterOutputs["portfolio"]["getCertificates"][number];

function formatCertDate(value?: string | null) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  }
  return value;
}

function getCertificatePreviewSrc(url: string): string {
  if (url.startsWith("/media/") && /\.pdf(\?|$)/i.test(url)) {
    return url.includes("?") ? `${url}&preview=1` : `${url}?preview=1`;
  }
  return url;
}

export function CertificatesSection({
  certificates,
}: {
  certificates: RouterOutputs["portfolio"]["getCertificates"];
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [previewCert, setPreviewCert] = useState<CertificateItem | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const c of certificates) {
      unique.add(normalizeBlogCategory(c.category));
    }
    return ["All", ...Array.from(unique)];
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    if (selectedCategory === "All") return certificates;
    return certificates.filter(c => normalizeBlogCategory(c.category) === selectedCategory);
  }, [certificates, selectedCategory]);

  const safePreviewBadge = getSafeHref(previewCert?.badgeUrl);
  const safePreviewVerify = getSafeHref(previewCert?.verificationUrl);

  return (
    <motion.section
      id="certificates"
      className="border-t border-border py-20"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto mb-10 max-w-3xl space-y-4 text-center">
          <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Credentials &amp; Verification
          </span>
          <h2 className="font-serif text-3xl font-bold md:text-4xl">Certificates &amp; Awards</h2>
          <p className="text-muted-foreground">
            Professionally certified across DevOps &amp; Cloud, IoT &amp; Embedded, Software Development, AI, and UI/UX.
          </p>
        </div>

        {/* Category Filter Pills (shown when multiple categories exist) */}
        {categories.length > 2 && (
          <div className="mb-10 flex flex-wrap items-center justify-center gap-2">
            {categories.map(category => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {filteredCertificates.map(c => {
            const safeBadgeUrl = getSafeHref(c.badgeUrl);
            const safeVerifyUrl = getSafeHref(c.verificationUrl);

            return (
              <div
                key={c.id}
                className="flex flex-col justify-between space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm transition-colors hover:border-primary/50"
              >
                <div className="space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <Badge variant="outline" className="mb-2 font-mono text-xs">
                      {normalizeBlogCategory(c.category)}
                    </Badge>
                    <h3 className="font-serif text-lg font-bold leading-snug">{c.title}</h3>
                    {c.issuer && <p className="mt-1 text-xs text-muted-foreground">{c.issuer}</p>}
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-4 font-mono text-xs text-muted-foreground">
                  {c.credentialId && <div className="truncate">ID: {c.credentialId}</div>}
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span>Issued: {formatCertDate(c.issueDate)}</span>
                    {c.expiryDate && <span>Exp: {formatCertDate(c.expiryDate)}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1 font-sans">
                    {safeBadgeUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFailed(false);
                          setPreviewCert(c);
                        }}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> View Certificate
                      </button>
                    )}
                    {safeVerifyUrl && (
                      <a
                        href={safeVerifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Verify <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* In-Page Certificate Preview Modal */}
      <Dialog
        open={previewCert !== null}
        onOpenChange={open => {
          if (!open) setPreviewCert(null);
        }}
      >
        <DialogContent className="flex max-h-[90vh] flex-col border-border bg-card text-card-foreground sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{previewCert?.title}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {[
                previewCert?.issuer,
                previewCert?.issueDate ? `Issued ${formatCertDate(previewCert.issueDate)}` : null,
                previewCert?.credentialId ? `ID: ${previewCert.credentialId}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2">
            {safePreviewBadge && !previewFailed ? (
              <img
                src={getCertificatePreviewSrc(safePreviewBadge)}
                alt={previewCert?.title || "Certificate preview"}
                className="max-h-[60vh] w-auto max-w-full rounded object-contain bg-white"
                onError={() => setPreviewFailed(true)}
              />
            ) : (
              <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
                <FileText className="h-10 w-10 opacity-50" />
                <p>Preview unavailable for this document format.</p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {safePreviewBadge && (
                <Button variant="outline" size="sm" asChild>
                  <a href={safePreviewBadge} target="_blank" rel="noopener noreferrer" className="gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" /> Open Full File
                  </a>
                </Button>
              )}
              {safePreviewVerify && (
                <Button size="sm" asChild>
                  <a href={safePreviewVerify} target="_blank" rel="noopener noreferrer" className="gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" /> Verify Credential
                  </a>
                </Button>
              )}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPreviewCert(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.section>
  );
}
