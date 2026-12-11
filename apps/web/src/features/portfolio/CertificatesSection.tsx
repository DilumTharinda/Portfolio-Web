import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Award, ExternalLink, FileText, Maximize2, X } from "lucide-react";
import { BLOG_CATEGORIES, normalizeBlogCategory } from "@shared/const";
import { getSafeHref } from "@/lib/safeUrl";
import { ScrollReveal, StaggerContainer, StaggerItem } from "@/components/motion/ScrollReveal";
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

function isPdfUrl(url: string): boolean {
  return /\.pdf(\?|$)/i.test(url) || url.includes("format=pdf");
}

function getCertificateImagePreviewSrc(url: string): string | null {
  if (url.startsWith("/media/") && isPdfUrl(url) && !url.includes("rt=raw")) {
    return url.includes("?") ? `${url}&preview=1` : `${url}?preview=1`;
  }
  if (!isPdfUrl(url)) {
    return url;
  }
  return null;
}

export function CertificatesSection({
  certificates,
}: {
  certificates: RouterOutputs["portfolio"]["getCertificates"];
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [previewCert, setPreviewCert] = useState<CertificateItem | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<number, boolean>>({});
  const [modalImgFailed, setModalImgFailed] = useState(false);

  // Only show standardized Admin Panel categories that currently have at least 1 certificate
  const { visibleCategories, categoryCounts } = useMemo(() => {
    const counts: Record<string, number> = { All: certificates.length };
    for (const c of certificates) {
      const cat = normalizeBlogCategory(c.category);
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    const ordered = BLOG_CATEGORIES.filter(cat => (counts[cat] ?? 0) > 0);
    return {
      visibleCategories: ["All", ...ordered],
      categoryCounts: counts,
    };
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    if (selectedCategory === "All") return certificates;
    return certificates.filter(c => normalizeBlogCategory(c.category) === selectedCategory);
  }, [certificates, selectedCategory]);

  const safePreviewBadge = getSafeHref(previewCert?.badgeUrl);
  const safePreviewVerify = getSafeHref(previewCert?.verificationUrl);
  const modalPreviewImg = safePreviewBadge ? getCertificateImagePreviewSrc(safePreviewBadge) : null;
  const modalIsPdf = safePreviewBadge ? isPdfUrl(safePreviewBadge) : false;

  return (
    <section
      id="certificates"
      className="overflow-x-clip border-t border-border py-10 md:py-12"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal variant="drop-down" className="mx-auto mb-7 max-w-3xl space-y-2 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Certificates &amp; Awards
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Verified credentials across DevOps &amp; Cloud, IoT &amp; Embedded, Software Development, AI, and UI/UX.
          </p>
        </ScrollReveal>

        {/* Category Filter Pills (only populated Admin categories, with counts) */}
        {visibleCategories.length > 2 && (
          <ScrollReveal variant="fade-up" delay={0.08} className="mb-7 flex flex-wrap items-center justify-center gap-2">
            {visibleCategories.map(category => {
              const count = categoryCounts[category] ?? 0;
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? "border-foreground bg-foreground text-background shadow-sm"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  }`}
                >
                  <span>{category}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                      isActive ? "bg-background/20 text-background" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </ScrollReveal>
        )}

        {filteredCertificates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
            <p className="text-sm text-muted-foreground">No certificates available in this category yet.</p>
          </div>
        ) : (
          <StaggerContainer
            key={selectedCategory}
            stagger={0.08}
            className="portfolio-depth-grid grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredCertificates.map(c => {
              const safeBadgeUrl = getSafeHref(c.badgeUrl);
              const safeVerifyUrl = getSafeHref(c.verificationUrl);
              const thumbSrc = safeBadgeUrl ? getCertificateImagePreviewSrc(safeBadgeUrl) : null;
              const isPdf = safeBadgeUrl ? isPdfUrl(safeBadgeUrl) : false;
              const showImg = Boolean(thumbSrc && !failedThumbIds[c.id]);

              const openPreview = () => {
                if (!safeBadgeUrl) return;
                setModalImgFailed(false);
                setPreviewCert(c);
              };

              return (
                <StaggerItem key={c.id} variant="blur-left" className="flex">
                <div
                  role={safeBadgeUrl ? "button" : undefined}
                  tabIndex={safeBadgeUrl ? 0 : undefined}
                  onClick={openPreview}
                  onKeyDown={e => {
                    if (safeBadgeUrl && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      openPreview();
                    }
                  }}
                  className={`portfolio-depth-card group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm ${
                    safeBadgeUrl
                      ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      : ""
                  }`}
                >
                  {/* Always-Visible Certificate Visual Preview (Image or PDF) */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted/40">
                    {showImg && thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={c.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full bg-white object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03]"
                        onError={() =>
                          setFailedThumbIds(prev => (prev[c.id] ? prev : { ...prev, [c.id]: true }))
                        }
                      />
                    ) : safeBadgeUrl && isPdf ? (
                      <iframe
                        src={`${safeBadgeUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                        title={c.title}
                        className="pointer-events-none h-full w-full border-0 bg-white"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                        <Award className="h-10 w-10 opacity-45" />
                        <span className="font-mono text-[11px] uppercase tracking-wider">Certificate</span>
                      </div>
                    )}

                    {/* Category Pill Overlay */}
                    <div className="absolute left-3 top-3">
                      <Badge className="border border-border bg-background/90 font-mono text-[11px] text-foreground backdrop-blur-md">
                        {normalizeBlogCategory(c.category)}
                      </Badge>
                    </div>

                    {/* Hover Expand Indicator */}
                    {safeBadgeUrl && (
                      <div className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background/90 text-foreground opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                        <Maximize2 className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>

                  {/* Card Details */}
                  <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
                    <div>
                      <h3 className="line-clamp-2 text-base font-bold leading-snug text-foreground transition-colors group-hover:text-emerald-500">
                        {c.title}
                      </h3>
                      {c.issuer && <p className="mt-1 text-xs text-muted-foreground">{c.issuer}</p>}
                    </div>

                    <div className="space-y-1.5 border-t border-border pt-3.5 font-mono text-xs text-muted-foreground">
                      {c.credentialId && <div className="truncate">ID: {c.credentialId}</div>}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>Issued: {formatCertDate(c.issueDate)}</span>
                        {c.expiryDate && <span>Exp: {formatCertDate(c.expiryDate)}</span>}
                        {safeVerifyUrl && (
                          <a
                            href={safeVerifyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-sans font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            Verify <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        )}
      </div>

      {/* Full-Size Certificate Lightbox Modal */}
      <Dialog
        open={previewCert !== null}
        onOpenChange={open => {
          if (!open) setPreviewCert(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-transparent p-0 text-foreground shadow-none sm:h-[92vh] sm:max-h-[92vh] sm:w-[94vw] sm:max-w-5xl sm:rounded-2xl"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.965 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-full w-full flex-col overflow-hidden bg-background sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl"
          >
          <DialogHeader className="relative flex shrink-0 flex-row items-center justify-between gap-3 border-b border-border bg-card/95 px-4 py-3.5 text-left sm:px-6 sm:py-4">
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-emerald-500/80 via-emerald-400 to-transparent"
            />
            <div className="min-w-0">
              <DialogTitle className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
                {previewCert?.title}
              </DialogTitle>
              <DialogDescription className="mt-0.5 truncate text-xs text-muted-foreground">
                {[
                  previewCert?.issuer,
                  previewCert?.issueDate ? `Issued ${formatCertDate(previewCert.issueDate)}` : null,
                  previewCert?.credentialId ? `ID: ${previewCert.credentialId}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </DialogDescription>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {safePreviewBadge && (
                <Button variant="outline" size="sm" asChild className="hidden h-8 gap-1.5 text-xs sm:inline-flex">
                  <a href={safePreviewBadge} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Full File</span>
                  </a>
                </Button>
              )}
              {safePreviewVerify && (
                <Button size="sm" asChild className="hidden h-8 gap-1.5 text-xs sm:inline-flex">
                  <a href={safePreviewVerify} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Verify</span>
                  </a>
                </Button>
              )}
              <button
                type="button"
                onClick={() => setPreviewCert(null)}
                aria-label="Close certificate preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground transition-colors hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </DialogHeader>

          <div className="backup-scroll flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted/30 p-3 sm:p-6">
            {safePreviewBadge && modalPreviewImg && !modalImgFailed ? (
              <img
                src={modalPreviewImg}
                alt={previewCert?.title || "Certificate preview"}
                className="max-h-full w-auto max-w-full rounded-lg border border-border bg-white object-contain shadow-lg"
                onError={() => setModalImgFailed(true)}
              />
            ) : safePreviewBadge && modalIsPdf ? (
              <iframe
                src={safePreviewBadge}
                title={previewCert?.title || "Certificate PDF"}
                className="h-full min-h-[65vh] w-full rounded-lg border border-border bg-white shadow-lg"
              />
            ) : (
              <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-muted-foreground">
                <FileText className="h-10 w-10 opacity-50" />
                <p>Preview unavailable for this document format.</p>
                {safePreviewBadge && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={safePreviewBadge} target="_blank" rel="noopener noreferrer" className="gap-1.5">
                      <ExternalLink className="h-3.5 w-3.5" /> Open Full File
                    </a>
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Mobile Footer Actions */}
          {(safePreviewBadge || safePreviewVerify) && (
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-card/95 px-4 py-3 sm:hidden">
              {safePreviewBadge && (
                <Button variant="outline" size="sm" asChild className="flex-1 gap-1.5 text-xs">
                  <a href={safePreviewBadge} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" /> Open File
                  </a>
                </Button>
              )}
              {safePreviewVerify && (
                <Button size="sm" asChild className="flex-1 gap-1.5 text-xs">
                  <a href={safePreviewVerify} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" /> Verify
                  </a>
                </Button>
              )}
            </div>
          )}
          </motion.div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
