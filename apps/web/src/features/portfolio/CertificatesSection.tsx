import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Award, FileText } from "lucide-react";
import { normalizeBlogCategory } from "@shared/const";
import type { RouterOutputs } from "@/lib/trpc";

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

export function CertificatesSection({
  certificates,
}: {
  certificates: RouterOutputs["portfolio"]["getCertificates"];
}) {
  return (
    <motion.section 
      id="certificates" 
      className="py-20 border-t border-border"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Credentials &amp; Verification</span>
          <h2 className="text-3xl md:text-4xl font-serif font-bold">Certificates &amp; Awards</h2>
          <p className="text-muted-foreground">
            Professionally certified across DevOps &amp; Cloud, IoT &amp; Embedded, Software Development, AI, and UI/UX.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {certificates.map((c) => (
            <div key={c.id} className="p-6 rounded-xl border border-border bg-card shadow-sm flex flex-col justify-between space-y-4 hover:border-primary/50 transition-colors">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <Badge variant="outline" className="text-xs font-mono mb-2">
                    {normalizeBlogCategory(c.category)}
                  </Badge>
                  <h3 className="font-serif font-bold text-lg leading-snug">{c.title}</h3>
                  {c.issuer && <p className="text-xs text-muted-foreground mt-1">{c.issuer}</p>}
                </div>
              </div>

              <div className="pt-4 border-t border-border space-y-2 text-xs font-mono text-muted-foreground">
                {c.credentialId && <div>ID: {c.credentialId}</div>}
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>Issued: {formatCertDate(c.issueDate)}</span>
                  {c.expiryDate && <span>Exp: {formatCertDate(c.expiryDate)}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1 font-sans">
                  {c.badgeUrl && (
                    <a
                      href={c.badgeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                    >
                      <FileText className="w-3 h-3" /> View Certificate
                    </a>
                  )}
                  {c.verificationUrl && (
                    <a 
                      href={c.verificationUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                    >
                      Verify <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
