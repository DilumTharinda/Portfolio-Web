import { useState, useRef } from "react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { writeBootProfileCache } from "@/lib/bootProfileCache";
import { Activity, BriefcaseBusiness, Check, ChevronRight, FileText, Home as HomeIcon, Image as ImageIcon, Info, Layers, Link2, Mail, Palette, Pencil, Radio, Terminal, Upload, UserRound } from "lucide-react";
import { MediaUploadInput } from "@/features/admin/components/MediaUploadInput";
import { clearFormDraft, readFormDraft, useFormDraftAutosave } from "../hooks/useFormDraft";

export function ProfileTab({
  profile,
  refetchProfile,
}: {
  profile: RouterOutputs["portfolio"]["getProfile"] | undefined;
  refetchProfile: () => unknown;
}) {
  const [savedDraft] = useState(() =>
    readFormDraft<{
      profileName: string;
      profileTitle: string;
      profileBio: string;
      profileAvatarUrl: string;
      profileCvUrl: string;
      profileGithubUrl: string;
      profileLinkedinUrl: string;
      profileTwitterUrl: string;
      profileEmail: string;
      activeTheme: "devops" | "iot" | "fullstack";
    }>("profile-form")
  );
  const [hasActiveDraft, setHasActiveDraft] = useState(() => Boolean(savedDraft));

  // Profile form state (restores unsaved draft first, else loaded profile)
  const [profileName, setProfileName] = useState(() => savedDraft?.profileName ?? profile?.name ?? "");
  const [profileTitle, setProfileTitle] = useState(() => savedDraft?.profileTitle ?? profile?.title ?? "");
  const [profileBio, setProfileBio] = useState(() => savedDraft?.profileBio ?? profile?.bio ?? "");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(
    () => savedDraft?.profileAvatarUrl ?? profile?.avatarUrl ?? ""
  );
  const [profileCvUrl, setProfileCvUrl] = useState(() => savedDraft?.profileCvUrl ?? profile?.cvUrl ?? "");
  const avatarUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [profileGithubUrl, setProfileGithubUrl] = useState(
    () => savedDraft?.profileGithubUrl ?? profile?.githubUrl ?? ""
  );
  const [profileLinkedinUrl, setProfileLinkedinUrl] = useState(
    () => savedDraft?.profileLinkedinUrl ?? profile?.linkedinUrl ?? ""
  );
  const [profileTwitterUrl, setProfileTwitterUrl] = useState(
    () => savedDraft?.profileTwitterUrl ?? profile?.twitterUrl ?? ""
  );
  const [profileEmail, setProfileEmail] = useState(() => savedDraft?.profileEmail ?? profile?.email ?? "");
  const [activeTheme, setActiveTheme] = useState<"devops" | "iot" | "fullstack">(
    () => savedDraft?.activeTheme ?? ((profile?.activeTheme as "devops" | "iot" | "fullstack") ?? "devops")
  );
  const [profileTab, setProfileTab] = useState<"personal" | "social" | "contact">("personal");

  const [syncedProfile, setSyncedProfile] = useState(profile);
  if (profile && profile !== syncedProfile) {
    setSyncedProfile(profile);
    if (!hasActiveDraft) {
      setProfileName(profile.name ?? "");
      setProfileTitle(profile.title ?? "");
      setProfileBio(profile.bio ?? "");
      setProfileAvatarUrl(profile.avatarUrl ?? "");
      setProfileCvUrl(profile.cvUrl ?? "");
      setProfileGithubUrl(profile.githubUrl ?? "");
      setProfileLinkedinUrl(profile.linkedinUrl ?? "");
      setProfileTwitterUrl(profile.twitterUrl ?? "");
      setProfileEmail(profile.email ?? "");
      setActiveTheme((profile.activeTheme as "devops" | "iot" | "fullstack") ?? "devops");
    }
  }

  const updateProfile = trpc.portfolio.updateProfile.useMutation({
    onSuccess: (_data, variables) => {
      clearFormDraft("profile-form");
      setHasActiveDraft(false);
      writeBootProfileCache({
        name: variables.name,
        title: variables.title,
        email: variables.email,
        githubUrl: variables.githubUrl,
        activeTheme: variables.activeTheme,
      });
      toast.success("Profile and active theme updated successfully!");
      refetchProfile();
    },
    onError: (err) => toast.error(getFriendlyErrorMessage(err, "Could not save profile changes.")),
  });
  const savedProfile = profile;
  const profileIsDirty = !!savedProfile && (
    profileName !== (savedProfile.name ?? "") ||
    profileTitle !== (savedProfile.title ?? "") ||
    profileBio !== (savedProfile.bio ?? "") ||
    profileAvatarUrl !== (savedProfile.avatarUrl ?? "") ||
    profileCvUrl !== (savedProfile.cvUrl ?? "") ||
    profileGithubUrl !== (savedProfile.githubUrl ?? "") ||
    profileLinkedinUrl !== (savedProfile.linkedinUrl ?? "") ||
    profileTwitterUrl !== (savedProfile.twitterUrl ?? "") ||
    profileEmail !== (savedProfile.email ?? "") ||
    activeTheme !== (savedProfile.activeTheme ?? "devops")
  );
  useFormDraftAutosave({
    key: "profile-form",
    enabled: profileIsDirty,
    hasContent: profileIsDirty,
    data: {
      profileName,
      profileTitle,
      profileBio,
      profileAvatarUrl,
      profileCvUrl,
      profileGithubUrl,
      profileLinkedinUrl,
      profileTwitterUrl,
      profileEmail,
      activeTheme,
    },
  });

  const discardProfileChanges = () => {
    clearFormDraft("profile-form");
    setHasActiveDraft(false);
    if (!savedProfile) return;
    setProfileName(savedProfile.name ?? "");
    setProfileTitle(savedProfile.title ?? "");
    setProfileBio(savedProfile.bio ?? "");
    setProfileAvatarUrl(savedProfile.avatarUrl ?? "");
    setProfileCvUrl(savedProfile.cvUrl ?? "");
    setProfileGithubUrl(savedProfile.githubUrl ?? "");
    setProfileLinkedinUrl(savedProfile.linkedinUrl ?? "");
    setProfileTwitterUrl(savedProfile.twitterUrl ?? "");
    setProfileEmail(savedProfile.email ?? "");
    setActiveTheme((savedProfile.activeTheme as "devops" | "iot" | "fullstack") ?? "devops");
  };

  return (
    <div className="admin-profile-page flex min-h-0 flex-1 flex-col gap-4">
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <HomeIcon className="h-4 w-4" />
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium text-foreground">Profile &amp; Theme</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="profile-heading-icon rounded-2xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-400">
          <UserRound className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Profile &amp; Theme</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your portfolio profile, personal details, social links, contact information, and homepage theme.
          </p>
        </div>
      </div>
    </div>
    <form
      onSubmit={event => {
        event.preventDefault();
        if (!profileName.trim() || !profileTitle.trim() || !profileBio.trim()) {
          setProfileTab("personal");
          toast.error("Complete your name, professional title, and bio before saving.");
          return;
        }
        updateProfile.mutate({
          name: profileName,
          title: profileTitle,
          bio: profileBio,
          avatarUrl: profileAvatarUrl,
          cvUrl: profileCvUrl,
          githubUrl: profileGithubUrl,
          linkedinUrl: profileLinkedinUrl,
          twitterUrl: profileTwitterUrl,
          email: profileEmail,
          activeTheme,
        });
      }}
      className="admin-profile-form flex w-full min-h-0 min-w-0 flex-1 flex-col gap-4"
    >
      <div className="profile-content-grid grid min-h-[430px] min-w-0 flex-1 grid-cols-1 items-stretch gap-[17px] xl:grid-cols-[minmax(23rem,0.895fr)_minmax(0,1.6fr)]">
        <div className="profile-overview-column flex min-w-0 flex-col gap-[13px]">
          <Card className="profile-overview-card overflow-hidden rounded-2xl border-border/80 bg-card shadow-sm">
            <CardHeader className="profile-overview-header flex flex-row items-center justify-between gap-3 border-b border-border/70 pb-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="rounded-xl bg-sky-500/10 p-1.5 text-sky-500"><ImageIcon className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <CardTitle className="text-lg">Profile Overview</CardTitle>
                  <CardDescription>Your public profile information and media.</CardDescription>
                </div>
              </div>
              <span className="profile-active-badge inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-500">
                <Check className="h-3.5 w-3.5" /> Active
              </span>
            </CardHeader>
            <CardContent className="space-y-[11px] p-3 pb-[13px]">
              <div className="flex min-w-0 items-center gap-4 px-2">
                <div className="relative h-[104px] w-[104px] shrink-0 overflow-visible rounded-full border-2 border-sky-500/40 bg-muted shadow-md">
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-sky-500/20 to-violet-500/20 text-3xl font-semibold text-sky-500">
                    {(profileName || "P").charAt(0).toUpperCase()}
                  </div>
                  {profileAvatarUrl && (
                    <img
                      src={profileAvatarUrl}
                      alt={`${profileName || "Profile"} avatar`}
                      className="absolute inset-0 h-full w-full rounded-full object-cover"
                      onError={event => { event.currentTarget.style.display = "none"; }}
                    />
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="default"
                    aria-label="Upload profile picture"
                    title="Upload profile picture"
                    className="profile-avatar-edit absolute -bottom-1 -right-1 z-10 h-8 w-8 rounded-full border-2 border-card bg-sky-500 text-white shadow-md hover:bg-sky-400"
                    onClick={() => avatarUploadInputRef.current?.click()}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xl font-semibold">{profileName || "Your name"}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{profileTitle || "Professional title"}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="profile-media-row group flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-1">
                  <span className="shrink-0 rounded-lg bg-sky-500/10 p-2 text-sky-500"><ImageIcon className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">Profile Picture (Avatar)</p>
                    <p className="text-sm text-muted-foreground">Crop and resize to a square avatar</p>
                  </div>
                  <div className="w-auto min-w-0">
                    <MediaUploadInput
                      value={profileAvatarUrl}
                      onChange={setProfileAvatarUrl}
                      folder="profile"
                      accept="image/*"
                      buttonLabel="Upload"
                      placeholder="Image URL"
                      className="!flex-row"
                      compact
                      cropImage
                      onUploadInputReady={input => { avatarUploadInputRef.current = input; }}
                    />
                  </div>
                </div>
                <div className="profile-media-row group flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-1">
                  <span className="shrink-0 rounded-lg bg-violet-500/10 p-2 text-violet-500"><FileText className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">Professional CV (PDF)</p>
                    <p className="text-sm text-muted-foreground">PDF file for download (optional)</p>
                  </div>
                  <div className="w-auto min-w-0">
                    <MediaUploadInput
                      value={profileCvUrl}
                      onChange={setProfileCvUrl}
                      folder="cv"
                      accept=".pdf,application/pdf"
                      buttonLabel="Upload"
                      requirePdf
                      placeholder="PDF URL"
                      className="!flex-row"
                      compact
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="profile-theme-panel overflow-hidden rounded-2xl border-border/80 bg-card shadow-sm">
            <CardHeader className="flex flex-row items-center gap-3 pb-4">
              <span className="rounded-xl bg-cyan-500/10 p-2 text-cyan-500"><Palette className="h-5 w-5" /></span>
              <div>
                <CardTitle className="text-lg">Homepage Theme Style</CardTitle>
                <CardDescription>Select the default homepage theme for your portfolio.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="profile-theme-content grid grid-cols-3 gap-2 p-3 pb-[11px] pt-[13px] sm:gap-3">
              {([
                { value: "devops", label: "DevOps", detail: "Terminal", Icon: Terminal },
                { value: "iot", label: "IoT", detail: "Telemetry", Icon: Radio },
                { value: "fullstack", label: "Full Stack", detail: "Architecture", Icon: Layers },
              ] as const).map(({ value, label, detail, Icon }) => {
                const selected = activeTheme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveTheme(value)}
                    className={`profile-theme-card relative flex min-h-28 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      selected
                        ? "border-sky-500 bg-sky-500/10 text-sky-500 shadow-[0_0_0_1px_rgb(14_165_233/35%)]"
                        : "border-border bg-muted/20 text-muted-foreground hover:border-sky-500/50 hover:bg-sky-500/5 hover:text-foreground"
                    }`}
                  >
                    {selected && <span className="absolute right-2 top-2 rounded-full bg-sky-500 p-1 text-white"><Check className="h-3 w-3" /></span>}
                    <Icon className="h-8 w-8" />
                    <span className="text-sm font-semibold leading-tight">{label}</span>
                    <span className="text-xs leading-tight">{detail}</span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <Card className="profile-settings-panel min-w-0 overflow-hidden rounded-2xl border-border/80 bg-card shadow-sm">
          <div role="tablist" aria-label="Profile settings" className="grid grid-cols-3 gap-1 border-b border-border/70 bg-muted/20 p-1.5">
            {([
              { value: "personal", label: "Personal Details", Icon: UserRound },
              { value: "social", label: "Social Links", Icon: Link2 },
              { value: "contact", label: "Contact Details", Icon: Mail },
            ] as const).map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`profile-tab-${value}`}
                aria-selected={profileTab === value}
                aria-controls={`profile-panel-${value}`}
                onClick={() => setProfileTab(value)}
                className={`flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:px-4 ${
                  profileTab === value
                    ? "bg-sky-600 text-white shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <CardContent
            role="tabpanel"
            id={`profile-panel-${profileTab}`}
            aria-labelledby={`profile-tab-${profileTab}`}
            className="profile-settings-content min-h-[420px] px-0 pb-0 pt-[15px]"
          >
            {profileTab === "personal" && (
              <section className="profile-tab-card min-h-[304px] space-y-4 rounded-xl border border-border/70 bg-background/20 p-3">
                <div className="flex items-start gap-3 border-b border-border/70 pb-4">
                  <span className="rounded-xl bg-sky-500/10 p-2 text-sky-500"><Info className="h-5 w-5" /></span>
                  <div>
                    <h3 className="text-lg font-semibold">Personal Information</h3>
                    <p className="text-sm text-muted-foreground">Update your name, professional title, and bio/summary.</p>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-name">Full Name</Label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="profile-name" className="profile-input-with-icon" value={profileName} onChange={event => setProfileName(event.target.value)} required />
                    </div>
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-title">Professional Title</Label>
                    <div className="relative">
                      <BriefcaseBusiness className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="profile-title" className="profile-input-with-icon" value={profileTitle} onChange={event => setProfileTitle(event.target.value)} required />
                    </div>
                  </div>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="profile-bio" className="flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" />Professional Bio / Summary</Label>
                  <Textarea id="profile-bio" className="min-h-[160px] resize-y" value={profileBio} onChange={event => setProfileBio(event.target.value)} required />
                </div>
              </section>
            )}

            {profileTab === "social" && (
              <section className="profile-tab-card min-h-[304px] space-y-2 rounded-xl border border-border/70 bg-background/20 p-3">
                <div className="flex items-start gap-3 border-b border-border/70 pb-4">
                  <span className="rounded-xl bg-violet-500/10 p-2 text-violet-500"><Link2 className="h-5 w-5" /></span>
                  <div>
                    <h3 className="text-lg font-semibold">Social Links</h3>
                    <p className="text-sm text-muted-foreground">Connect your public profiles with portfolio visitors.</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-github">GitHub URL</Label>
                    <Input id="profile-github" type="url" value={profileGithubUrl} onChange={event => setProfileGithubUrl(event.target.value)} placeholder="https://github.com/username" />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-linkedin">LinkedIn URL</Label>
                    <Input id="profile-linkedin" type="url" value={profileLinkedinUrl} onChange={event => setProfileLinkedinUrl(event.target.value)} placeholder="https://linkedin.com/in/username" />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-youtube">YouTube URL</Label>
                    <Input id="profile-youtube" type="url" value={profileTwitterUrl} onChange={event => setProfileTwitterUrl(event.target.value)} placeholder="https://youtube.com/..." />
                  </div>
                </div>
              </section>
            )}

            {profileTab === "contact" && (
              <section className="profile-tab-card min-h-[304px] space-y-2 rounded-xl border border-border/70 bg-background/20 p-3">
                <div className="flex items-start gap-3 border-b border-border/70 pb-4">
                  <span className="rounded-xl bg-emerald-500/10 p-2 text-emerald-500"><Mail className="h-5 w-5" /></span>
                  <div>
                    <h3 className="text-lg font-semibold">Contact Details</h3>
                    <p className="text-sm text-muted-foreground">Choose the email shown to visitors for professional inquiries.</p>
                  </div>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="profile-email">Contact Email</Label>
                  <Input id="profile-email" type="email" value={profileEmail} onChange={event => setProfileEmail(event.target.value)} placeholder="name@domain.com" />
                  <p className="text-sm text-muted-foreground">This email is displayed publicly on your portfolio.</p>
                </div>
              </section>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="profile-save-bar flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/90 p-2.5 shadow-sm md:flex-row md:items-center md:justify-between md:px-4">
        <div className="flex items-center gap-3">
          <span className={`rounded-full p-2 ${profileIsDirty ? "bg-amber-500/10 text-amber-500" : "bg-emerald-500/10 text-emerald-500"}`}>
            {profileIsDirty ? <Activity className="h-5 w-5" /> : <Check className="h-5 w-5" />}
          </span>
          <p className="text-sm text-muted-foreground">
            {profileIsDirty ? "You have unsaved profile changes." : "Changes are published to your portfolio after saving."}
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="rounded-xl" onClick={discardProfileChanges} disabled={!profileIsDirty || updateProfile.isPending}>
            Discard Changes
          </Button>
          <Button type="submit" className="profile-save-button rounded-xl px-6 font-semibold transition-all" disabled={updateProfile.isPending || !profileIsDirty}>
            <Upload className="mr-2 h-4 w-4" />
            {updateProfile.isPending ? "Saving Profile..." : "Save Profile & Apply Theme"}
          </Button>
        </div>
      </div>
    </form>
    </div>
  );
}
