import { useState } from "react";
import { motion } from "framer-motion";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { getSafeHref } from "@/lib/safeUrl";
import { Github, Linkedin, Mail, Send, Youtube } from "lucide-react";
import type { Profile } from "@/types/profile";

export function ContactSection({ profile }: { profile: Profile | undefined }) {
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactSubject, setContactSubject] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const safeGithub = getSafeHref(profile?.githubUrl);
  const safeLinkedin = getSafeHref(profile?.linkedinUrl);
  const safeYoutube = getSafeHref(profile?.twitterUrl);
  const safeMailto = profile?.email ? getSafeHref(`mailto:${profile.email}`) : undefined;

  const submitContact = trpc.portfolio.submitContact.useMutation({
    onSuccess: () => {
      toast.success("Message sent successfully! I will get back to you shortly.");
      setContactName("");
      setContactEmail("");
      setContactSubject("");
      setContactMessage("");
      setHoneypot("");
    },
    onError: err => {
      toast.error(getFriendlyErrorMessage(err, "Could not send message. Please try again."));
    },
  });

  return (
    <motion.section
      id="contact"
      className="border-t border-border py-20"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Get In Touch
            </span>
            <h2 className="font-serif text-3xl font-bold md:text-4xl">
              Let&apos;s Build Something Exceptional
            </h2>
            <p className="leading-relaxed text-muted-foreground">
              Whether you are looking to architect high-availability cloud infrastructure, deploy IoT edge telemetry pipelines, or scale an enterprise web platform, I am ready to collaborate.
            </p>

            <div className="space-y-3.5 pt-4 font-mono text-sm">
              {safeMailto && profile?.email && (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Mail className="h-5 w-5 shrink-0 text-primary" />
                  <a href={safeMailto} className="truncate hover:text-foreground hover:underline">
                    {profile.email}
                  </a>
                </div>
              )}
              {safeGithub && (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Github className="h-5 w-5 shrink-0 text-primary" />
                  <a href={safeGithub} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline">
                    GitHub Profile
                  </a>
                </div>
              )}
              {safeLinkedin && (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Linkedin className="h-5 w-5 shrink-0 text-primary" />
                  <a href={safeLinkedin} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline">
                    LinkedIn Profile
                  </a>
                </div>
              )}
              {safeYoutube && (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Youtube className="h-5 w-5 shrink-0 text-primary" />
                  <a href={safeYoutube} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline">
                    YouTube Channel
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="p-6 shadow-md md:p-8">
              <form
                onSubmit={e => {
                  e.preventDefault();
                  submitContact.mutate({
                    name: contactName,
                    email: contactEmail,
                    subject: contactSubject,
                    message: contactMessage,
                    website: honeypot,
                  });
                }}
                className="space-y-4"
              >
                {/* Invisible honeypot field to block automated spam bots */}
                <div aria-hidden="true" className="hidden">
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={e => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="contact-name">Your Name</Label>
                    <Input
                      id="contact-name"
                      value={contactName}
                      onChange={e => setContactName(e.target.value)}
                      required
                      placeholder="Jane Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contact-email">Email Address</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={e => setContactEmail(e.target.value)}
                      required
                      placeholder="jane@company.com"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-subject">Subject</Label>
                  <Input
                    id="contact-subject"
                    value={contactSubject}
                    onChange={e => setContactSubject(e.target.value)}
                    required
                    placeholder="Cloud Architecture Consultation"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-message">Message</Label>
                  <Textarea
                    id="contact-message"
                    className="min-h-[150px]"
                    value={contactMessage}
                    onChange={e => setContactMessage(e.target.value)}
                    required
                    placeholder="Describe your project, timeline, or engineering goals..."
                  />
                </div>

                <Button type="submit" size="lg" className="w-full gap-2 font-medium" disabled={submitContact.isPending}>
                  {submitContact.isPending ? (
                    "Sending..."
                  ) : (
                    <>
                      Send Message <Send className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
