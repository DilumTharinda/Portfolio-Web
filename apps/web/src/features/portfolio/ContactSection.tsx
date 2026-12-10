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
import { Github, Mail, Send } from "lucide-react";
import { Profile } from "@/types/profile";

export function ContactSection({ profile }: { profile: Profile | undefined }) {
  // Contact form state
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactSubject, setContactSubject] = useState("");
  const [contactMessage, setContactMessage] = useState("");

  const submitContact = trpc.portfolio.submitContact.useMutation({
    onSuccess: () => {
      toast.success("Message sent successfully! I will get back to you shortly.");
      setContactName("");
      setContactEmail("");
      setContactSubject("");
      setContactMessage("");
    },
    onError: (err) => {
      toast.error(getFriendlyErrorMessage(err, "Could not send message. Please try again."));
    },
  });

  return (
    <motion.section 
      id="contact" 
      className="py-20 border-t border-border"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7 }}
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-6">
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Get In Touch</span>
            <h2 className="text-3xl md:text-4xl font-serif font-bold">Let's Build Something Exceptional</h2>
            <p className="text-muted-foreground leading-relaxed">
              Whether you are looking to architect high-availability cloud infrastructure, deploy IoT edge telemetry pipelines, or scale an enterprise web platform, I am ready to collaborate.
            </p>

            <div className="space-y-4 pt-4 font-mono text-sm">
              <div className="flex items-center gap-3 text-muted-foreground">
                <Mail className="w-5 h-5 text-primary" />
                <span>{profile?.email || "alex.chen@executive-tech.io"}</span>
              </div>
              {profile?.githubUrl && (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Github className="w-5 h-5 text-primary" />
                  <a href={profile.githubUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">GitHub Profile</a>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="p-6 md:p-8 shadow-md">
              <form onSubmit={(e) => {
                e.preventDefault();
                submitContact.mutate({
                  name: contactName,
                  email: contactEmail,
                  subject: contactSubject,
                  message: contactMessage,
                });
              }} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Your Name</Label>
                    <Input 
                      value={contactName} 
                      onChange={e => setContactName(e.target.value)} 
                      required 
                      placeholder="Jane Doe" 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email Address</Label>
                    <Input 
                      type="email" 
                      value={contactEmail} 
                      onChange={e => setContactEmail(e.target.value)} 
                      required 
                      placeholder="jane@company.com" 
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Subject</Label>
                  <Input 
                    value={contactSubject} 
                    onChange={e => setContactSubject(e.target.value)} 
                    required 
                    placeholder="Cloud Architecture Consultation" 
                  />
                </div>

                <div className="space-y-2">
                  <Label>Message</Label>
                  <Textarea 
                    className="min-h-[150px]" 
                    value={contactMessage} 
                    onChange={e => setContactMessage(e.target.value)} 
                    required 
                    placeholder="Describe your project, timeline, or engineering goals..." 
                  />
                </div>

                <Button type="submit" size="lg" className="w-full gap-2 font-medium" disabled={submitContact.isPending}>
                  {submitContact.isPending ? "Sending..." : <>Send Message <Send className="w-4 h-4" /></>}
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
