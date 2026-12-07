import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { useTheme } from "@/contexts/ThemeContext";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity, ArrowLeft, ArrowUpRight, Award, Bell, BriefcaseBusiness, Check, ChevronLeft, ChevronRight, Clock3, Code2, Database, Download, ExternalLink, Eye, FileText, Filter, FolderGit2, FolderPlus,
  History, Home as HomeIcon, Image as ImageIcon, ImagePlus, Info, LayoutDashboard, Layers, Link2, Mail, Menu, Moon, MoreHorizontal, Palette, Plus,
  PanelLeftClose, PanelLeftOpen, Pencil, Radio, Search, ShieldCheck, Sun, Tag, Terminal,
  Trash2, Upload, UserRound, X,
} from "lucide-react";
import { Link } from "wouter";
import { AuditLogPanel } from "@/components/admin/AuditLogPanel";

type MediaFolder = "profile" | "cv" | "projects" | "certificates" | "blog";

const AvatarCropDialog = ({
  file,
  onCancel,
  onCrop,
  onOriginal,
  aspectRatio = 1,
  circleCrop = true,
  outputSizes = [256, 512, 1024],
  title = "Crop profile picture",
  description = "Move the image to position it in the circle, adjust the zoom, and choose the output resolution.",
}: {
  file: File | null;
  onCancel: () => void;
  onCrop: (file: File) => void;
  onOriginal: () => void;
  aspectRatio?: number;
  circleCrop?: boolean;
  outputSizes?: number[];
  title?: string;
  description?: string;
}) => {
  const [imageUrl, setImageUrl] = useState("");
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [outputSize, setOutputSize] = useState(512);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [stageDimensions, setStageDimensions] = useState({ width: 320, height: 320 });
  const imageRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);

  useEffect(() => {
    if (!file) {
      setImageUrl("");
      setImageSize(null);
      setZoom(1);
      setOutputSize(outputSizes[1] ?? outputSizes[0] ?? 512);
      setOffset({ x: 0, y: 0 });
      return;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setImageSize(null);
    setZoom(1);
    setOutputSize(outputSizes[1] ?? outputSizes[0] ?? 512);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file || !stageRef.current) return;
    const stage = stageRef.current;
    const observer = new ResizeObserver(() => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (width > 0 && height > 0) setStageDimensions({ width, height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [file]);

  const baseScale = imageSize
    ? Math.max(stageDimensions.width / imageSize.width, stageDimensions.height / imageSize.height)
    : 1;
  const renderedWidth = (imageSize?.width ?? stageDimensions.width) * baseScale * zoom;
  const renderedHeight = (imageSize?.height ?? stageDimensions.height) * baseScale * zoom;
  const maxOffsetX = Math.max(0, (renderedWidth - stageDimensions.width) / 2);
  const maxOffsetY = Math.max(0, (renderedHeight - stageDimensions.height) / 2);

  useEffect(() => {
    setOffset(current => ({
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, current.x)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, current.y)),
    }));
  }, [maxOffsetX, maxOffsetY]);

  const cropImage = async () => {
    if (!file || !imageRef.current || !imageSize) return;
    setIsProcessing(true);
    try {
      const scale = baseScale * zoom;
      const cropWidth = stageDimensions.width / scale;
      const cropHeight = stageDimensions.height / scale;
      const sourceX = Math.max(0, Math.min(imageSize.width - cropWidth, imageSize.width / 2 - offset.x / scale - cropWidth / 2));
      const sourceY = Math.max(0, Math.min(imageSize.height - cropHeight, imageSize.height / 2 - offset.y / scale - cropHeight / 2));
      const canvas = document.createElement("canvas");
      canvas.width = outputSize;
      canvas.height = Math.round(outputSize / aspectRatio);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare the cropped image.");
      if (circleCrop) {
        context.save();
        context.beginPath();
        context.arc(canvas.width / 2, canvas.height / 2, canvas.width / 2, 0, Math.PI * 2);
        context.clip();
      }
      context.drawImage(
        imageRef.current,
        sourceX,
        sourceY,
        cropWidth,
        cropHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      if (circleCrop) context.restore();

      const mimeType = circleCrop ? "image/png" : "image/webp";
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          result => result ? resolve(result) : reject(new Error("Could not encode the cropped image.")),
          mimeType,
        );
      });
      const name = file.name.replace(/\.[^.]+$/, "") || (circleCrop ? "profile-picture" : "project-image");
      const extension = circleCrop ? "png" : "webp";
      onCrop(new File([blob], `${name}-cropped.${extension}`, { type: mimeType }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Could not crop the ${circleCrop ? "profile picture" : "project image"}.`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={Boolean(file)} onOpenChange={open => { if (!open && !isProcessing) onCancel(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-background text-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div
          ref={stageRef}
          className={`relative mx-auto w-full max-w-80 touch-none cursor-grab overflow-hidden border border-border bg-black active:cursor-grabbing ${circleCrop ? "rounded-xl" : "rounded-lg"}`}
          style={{ aspectRatio }}
          onPointerDown={event => {
            if (!imageSize) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragStartRef.current = {
              x: event.clientX,
              y: event.clientY,
              offsetX: offset.x,
              offsetY: offset.y,
            };
          }}
          onPointerMove={event => {
            const start = dragStartRef.current;
            if (!start) return;
            setOffset({
              x: Math.max(-maxOffsetX, Math.min(maxOffsetX, start.offsetX + event.clientX - start.x)),
              y: Math.max(-maxOffsetY, Math.min(maxOffsetY, start.offsetY + event.clientY - start.y)),
            });
          }}
          onPointerUp={() => { dragStartRef.current = null; }}
          onPointerCancel={() => { dragStartRef.current = null; }}
        >
          {imageUrl && (
            <img
              ref={imageRef}
              src={imageUrl}
              alt={`${circleCrop ? "Profile picture" : "Project image"} crop preview`}
              draggable={false}
              onLoad={event => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
              onError={() => toast.error("This image could not be opened. Try a different picture.")}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
              style={{
                width: renderedWidth,
                height: renderedHeight,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />
          )}
          <div className={`pointer-events-none absolute inset-0 border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,0.48)] ring-1 ring-black/20 ${circleCrop ? "rounded-full" : "rounded-lg"}`} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Zoom</span>
            <span>{zoom.toFixed(1)}×</span>
          </div>
          <Slider
            aria-label="Crop zoom"
            min={1}
            max={3}
            step={0.05}
            value={[zoom]}
            onValueChange={([nextZoom]) => {
              setZoom(nextZoom);
              const nextScale = baseScale * nextZoom;
              const nextMaxX = imageSize ? Math.max(0, (imageSize.width * nextScale - stageDimensions.width) / 2) : 0;
              const nextMaxY = imageSize ? Math.max(0, (imageSize.height * nextScale - stageDimensions.height) / 2) : 0;
              setOffset(current => ({
                x: Math.max(-nextMaxX, Math.min(nextMaxX, current.x)),
                y: Math.max(-nextMaxY, Math.min(nextMaxY, current.y)),
              }));
            }}
            disabled={!imageSize || isProcessing}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">Output size</span>
          <div className="inline-flex rounded-lg border border-border bg-muted/50 p-1" role="group" aria-label="Cropped image output size">
            {outputSizes.map(size => (
              <Button
                key={size}
                type="button"
                variant={outputSize === size ? "default" : "ghost"}
                size="sm"
                aria-pressed={outputSize === size}
                className={outputSize === size
                  ? "h-8 bg-sky-600 px-3 text-white hover:bg-sky-500"
                  : "h-8 px-3 text-foreground hover:bg-accent"}
                onClick={() => setOutputSize(size)}
                disabled={isProcessing}
              >
                {circleCrop ? `${size}px` : `${size}×${Math.round(size / aspectRatio)}`}
              </Button>
            ))}
          </div>
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:flex-row">
          <Button type="button" variant="outline" className="h-10 border-border bg-background text-foreground hover:bg-accent" onClick={onCancel} disabled={isProcessing}>Cancel</Button>
          <Button type="button" variant="outline" className="h-10 border-border bg-background text-foreground hover:bg-accent" onClick={onOriginal} disabled={isProcessing}>Use original</Button>
          <Button type="button" className="col-span-2 h-10 bg-sky-600 text-white hover:bg-sky-500 sm:col-span-1" onClick={cropImage} disabled={!imageSize || isProcessing}>
            {isProcessing ? "Preparing..." : circleCrop ? "Crop & upload" : "Crop, resize & upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const MediaUploadInput = ({
  value,
  onChange,
  folder,
  accept = "image/*",
  buttonLabel = "Upload File",
  placeholder,
  requirePdf = false,
  className,
  compact = false,
  onUploadInputReady,
  cropImage = false,
  dropzone = false,
  originalValue = "",
  cropAspectRatio = 1,
  circleCrop = true,
  cropOutputSizes = [256, 512, 1024],
}: {
  value: string;
  onChange: (url: string) => void;
  folder: MediaFolder;
  accept?: string;
  buttonLabel?: string;
  placeholder?: string;
  requirePdf?: boolean;
  className?: string;
  compact?: boolean;
  onUploadInputReady?: (input: HTMLInputElement | null) => void;
  cropImage?: boolean;
  dropzone?: boolean;
  originalValue?: string;
  cropAspectRatio?: number;
  circleCrop?: boolean;
  cropOutputSizes?: number[];
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [fileToCrop, setFileToCrop] = useState<File | null>(null);
  const getSignature = trpc.portfolio.getMediaUploadSignature.useMutation();
  const deleteMedia = trpc.portfolio.deleteMediaByUrl.useMutation();

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    try {
      const sig = await getSignature.mutateAsync({ folder });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", sig.apiKey);
      formData.append("timestamp", String(sig.timestamp));
      formData.append("signature", sig.signature);
      formData.append("folder", sig.folder);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || "Cloudinary upload failed");
      }

      const data = await res.json();
      const prefix = `${sig.folder}/`;
      const rawId = typeof data.public_id === "string" && data.public_id.startsWith(prefix)
        ? data.public_id.slice(prefix.length)
        : (data.public_id || "").split("/").pop();
      const filename = data.format && rawId && !rawId.endsWith(`.${data.format}`)
        ? `${rawId}.${data.format}`
        : rawId;
      const rtQuery = data.resource_type && data.resource_type !== "image"
        ? `?rt=${data.resource_type}`
        : "";
      const cleanUrl = filename ? `/media/${folder}/${filename}${rtQuery}` : data.secure_url;
      onChange(cleanUrl);
      toast.success(cropImage ? `${circleCrop ? "Profile picture" : "Project image"} cropped and uploaded` : "File uploaded to Cloudinary");
    } catch (error: any) {
      toast.error(`Error uploading file: ${error.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectedFile = async (file?: File) => {
    if (!file) return;

    const acceptedTypes = accept.split(",").map(type => type.trim());
    if (file.type && !acceptedTypes.some(type => type.endsWith("/*") ? file.type.startsWith(type.slice(0, -1)) : type === file.type)) {
      toast.error("This file type is not supported");
      return;
    }

    if (requirePdf && file.type !== "application/pdf") {
      toast.error("Please upload a PDF file");
      return;
    }

    if (cropImage) {
      setFileToCrop(file);
      return;
    }
    await uploadFile(file);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    await handleSelectedFile(file);
    e.target.value = "";
  };

  const handleClear = async () => {
    if (!value) return;
    setIsDeleting(true);
    try {
      if (!dropzone || value !== originalValue) {
        const result = await deleteMedia.mutateAsync({ url: value });
        if ("reason" in result && result.reason === "error") {
          throw new Error("Cloudinary could not delete this image. Please try again.");
        }
      }
      onChange("");
      toast.success(dropzone ? "Project image removed" : "Media removed");
    } catch (error: any) {
      toast.error(`Error removing media: ${error.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className={`profile-media-upload flex min-w-0 flex-col gap-2 sm:flex-row ${className ?? ""}`}>
      {cropImage && (
        <AvatarCropDialog
          file={fileToCrop}
          aspectRatio={cropAspectRatio}
          circleCrop={circleCrop}
          outputSizes={cropOutputSizes}
          title={circleCrop ? "Crop profile picture" : "Crop project image"}
          description={circleCrop
            ? "Move the image to position it in the circle, adjust the zoom, and choose the output resolution."
            : "Move the image to frame a 16:9 project cover, adjust the zoom, and choose the output size."}
          onCancel={() => setFileToCrop(null)}
          onCrop={file => {
            setFileToCrop(null);
            void uploadFile(file);
          }}
          onOriginal={() => {
            if (!fileToCrop) return;
            const original = fileToCrop;
            setFileToCrop(null);
            void uploadFile(original);
          }}
        />
      )}
      {dropzone ? (
        <div
          className="project-image-dropzone"
          onDragOver={event => event.preventDefault()}
          onDrop={event => {
            event.preventDefault();
            void handleSelectedFile(event.dataTransfer.files[0]);
          }}
        >
          {value ? (
            <img src={value} alt="Project cover preview" className="project-dropzone-preview" />
          ) : (
            <Upload aria-hidden="true" />
          )}
          <strong>{isUploading ? "Uploading image..." : value ? "Image selected — drop or click to replace" : "Drag & drop an image here, or click to browse"}</strong>
          <span>{cropImage ? "Crop and resize after selecting · JPG, PNG, WebP · 16:9" : "Supported: JPG, PNG, WebP · Recommended: 1280 × 720 (16:9)"}</span>
          {value && (
            <Button
              type="button"
              variant="outline"
              className="project-image-remove"
              onClick={handleClear}
              disabled={isUploading || isDeleting || Boolean(fileToCrop)}
            >
              <Trash2 /> Remove image
            </Button>
          )}
          <input
            ref={onUploadInputReady}
            type="file"
            accept={accept}
            onChange={handleFileChange}
            className="project-dropzone-input"
            disabled={isUploading || isDeleting || Boolean(fileToCrop)}
            aria-label="Upload project image"
          />
        </div>
      ) : (
        <>
          {(!compact || isEditingUrl) && (
            <Input
              value={value}
              onChange={e => onChange(e.target.value)}
              placeholder={placeholder}
              aria-label={compact ? `${buttonLabel} URL` : undefined}
              className="min-w-0 flex-1"
            />
          )}
          <div className={`profile-media-actions flex shrink-0 gap-2 ${compact ? "relative" : ""}`}>
            {compact && !isEditingUrl && (
              <Button type="button" variant="outline" size="icon" className="profile-media-secondary-action" aria-label={`Edit ${buttonLabel} URL`} title="Edit URL" disabled={isUploading || isDeleting} onClick={() => setIsEditingUrl(true)}>
                <Link2 className="h-4 w-4" />
              </Button>
            )}
            {compact && isEditingUrl && (
              <Button type="button" variant="outline" onClick={() => setIsEditingUrl(false)}>
                Done
              </Button>
            )}
            <div className="relative w-full sm:w-auto">
              <Button type="button" variant="outline" disabled={isUploading || isDeleting || Boolean(fileToCrop)} className="w-full shrink-0 gap-2 border-sky-500/40 text-sky-500 hover:bg-sky-500/10 sm:w-auto">
                <Upload className="w-4 h-4" />
                {isUploading ? "Uploading..." : buttonLabel}
              </Button>
              <input
                ref={onUploadInputReady}
                type="file"
                accept={accept}
                onChange={handleFileChange}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                disabled={isUploading || isDeleting || Boolean(fileToCrop)}
                title={buttonLabel}
              />
            </div>
            {value && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleClear}
                disabled={isUploading || isDeleting}
                title="Delete media"
                className="profile-media-secondary-action shrink-0 self-start text-destructive hover:text-destructive sm:self-auto"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

type StatCardProps = {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  section: string;
  onClick: () => void;
};

function StatCard({ label, value, icon: Icon, section, onClick }: StatCardProps) {
  return (
    <Card className="dashboard-stat-card" data-section={section}>
      <CardContent className="flex min-w-0 items-center gap-3 p-3">
        <span className="dashboard-stat-icon">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="dashboard-stat-label">{label}</p>
          <p className="dashboard-stat-value">{value.toLocaleString()}</p>
          <p className="dashboard-stat-caption">Current portfolio total</p>
        </div>
        <button type="button" className="dashboard-stat-link ml-auto shrink-0" aria-label={`Manage ${label}`} onClick={onClick}>
          <ArrowUpRight />
        </button>
      </CardContent>
    </Card>
  );
}

type ActivityRecord = {
  id: string | number;
  type: string;
  item: string;
  timestamp?: number;
};

function getRecordTimestamp(record: Record<string, any>) {
  const value = record.updatedAt ?? record.createdAt ?? record.issueDate;
  if (!value) return undefined;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

const navigationItems = [
  { value: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { value: "profile", label: "Profile & Theme", icon: UserRound },
  { value: "skills", label: "Skills", icon: Code2 },
  { value: "projects", label: "Projects", icon: FolderGit2 },
  { value: "certificates", label: "Certificates", icon: Award },
  { value: "blog", label: "Blog Posts", icon: FileText },
  { value: "messages", label: "Messages", icon: Mail },
  { value: "audit", label: "Audit Log", icon: History },
  { value: "database", label: "Database Backup", icon: Database },
];

function DashboardOverview({
  projects,
  blogPosts,
  certificates,
  messages,
  skills,
  onNavigate,
}: {
  projects: any[];
  blogPosts: any[];
  certificates: any[];
  messages: any[];
  skills: any[];
  onNavigate: (section: string) => void;
}) {
  const [trafficDays, setTrafficDays] = useState<7 | 30 | 90>(7);
  const trafficSources = trpc.portfolio.getTrafficSources.useQuery(
    { days: trafficDays },
    { staleTime: 60_000 },
  );
  const { theme } = useTheme();
  const stats = [
    { label: "Total Projects", value: projects.length, icon: FolderGit2, section: "projects" },
    { label: "Published Blogs", value: blogPosts.length, icon: FileText, section: "blog" },
    { label: "Certificates", value: certificates.length, icon: Award, section: "certificates" },
    { label: "Inbox Messages", value: messages.length, icon: Mail, section: "messages" },
  ];
  const records: ActivityRecord[] = [
    ...projects.map((record: any) => ({ id: `project-${record.id}`, type: "Project", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...blogPosts.map((record: any) => ({ id: `blog-${record.id}`, type: "Blog post", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...certificates.map((record: any) => ({ id: `certificate-${record.id}`, type: "Certificate", item: record.title, timestamp: getRecordTimestamp(record) })),
    ...messages.map((record: any) => ({ id: `message-${record.id}`, type: "Message", item: record.subject || `Message from ${record.name}`, timestamp: getRecordTimestamp(record) })),
    ...skills.map((record: any) => ({ id: `skill-${record.id}`, type: "Skill", item: record.name, timestamp: getRecordTimestamp(record) })),
  ];
  const datedRecords = records.filter(record => record.timestamp !== undefined);
  const chartData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const start = date.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    return {
      day: date.toLocaleDateString(undefined, { weekday: "short" }),
      updates: datedRecords.filter(record => record.timestamp! >= start && record.timestamp! < end).length,
    };
  });
  const latestActivity = [...datedRecords]
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, 6);
  const trafficByDay = new Map((trafficSources.data?.daily ?? []).map(item => [item.day, item.visits]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const trafficChartData = Array.from({ length: trafficDays }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (trafficDays - index - 1));
    const dateKey = date.toISOString().slice(0, 10);
    return {
      day: trafficDays === 7
        ? date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })
        : date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
      visits: trafficByDay.get(dateKey) ?? 0,
    };
  });
  const topTrafficSources = trafficSources.data?.sources.slice(0, 3) ?? [];

  return (
    <div className={`admin-dashboard ${theme === "dark" ? "is-dark" : "is-light"}`}>
      <div className="dashboard-page-heading">
        <div className="dashboard-breadcrumb"><HomeIcon /><span>/</span><span>Dashboard</span></div>
        <div className="dashboard-heading-content">
          <span className="dashboard-heading-icon"><LayoutDashboard /></span>
          <div>
            <h1>Dashboard Overview</h1>
            <p>Manage your portfolio content and track your overall activity.</p>
          </div>
        </div>
      </div>

      <div className="dashboard-stats-grid">
        {stats.map(stat => (
          <StatCard
            key={stat.label}
            {...stat}
            onClick={() => onNavigate(stat.section)}
          />
        ))}
      </div>

      <div className="dashboard-analytics-grid">
        <Card className="dashboard-panel dashboard-activity-panel">
          <CardHeader className="dashboard-panel-header">
            <span className="dashboard-panel-icon"><Activity /></span>
            <div>
              <CardTitle>Portfolio Activity</CardTitle>
              <CardDescription>Content updates recorded over the last seven days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="dashboard-activity-content">
            <div className="dashboard-activity-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--dashboard-chart)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--dashboard-chart)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }}
                    labelStyle={{ color: "var(--muted-foreground)" }}
                  />
                  <Area type="monotone" dataKey="updates" name="Content updates" stroke="var(--dashboard-chart)" strokeWidth={2} fill="url(#activityFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {datedRecords.length === 0 && (
              <p className="mt-2 text-center text-xs text-muted-foreground">Activity appears here when your content includes a recorded date.</p>
            )}
          </CardContent>
        </Card>

        <Card className="dashboard-panel dashboard-traffic-panel">
          <CardHeader className="dashboard-panel-header dashboard-traffic-header">
            <span className="dashboard-panel-icon"><Layers /></span>
            <div className="min-w-0">
              <CardTitle>Traffic Sources</CardTitle>
              <CardDescription>Visit and source totals only. Data is retained for 90 days.</CardDescription>
            </div>
            <select
              aria-label="Traffic sources date range"
              value={trafficDays}
              onChange={event => {
                const nextDays = Number(event.target.value);
                if (nextDays === 7 || nextDays === 30 || nextDays === 90) setTrafficDays(nextDays);
              }}
              className="dashboard-range-select"
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </CardHeader>
          <CardContent className="dashboard-traffic-content">
            {trafficSources.isError ? (
              <div className="dashboard-traffic-placeholder flex flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm text-destructive">Could not load traffic analytics.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void trafficSources.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !trafficSources.data ? (
              <div className="dashboard-traffic-placeholder flex items-center justify-center text-sm text-muted-foreground">
                Loading traffic analytics…
              </div>
            ) : (
              <div className="dashboard-traffic-data">
                {trafficSources.data.total === 0 ? (
                  <div className="dashboard-traffic-empty">
                    <Activity className="h-8 w-8 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No visits recorded yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">Traffic sources will appear here as visitors browse the portfolio.</p>
                  </div>
                ) : (
                  <>
                    <div className="dashboard-traffic-summary">
                      <span>Visits in the last {trafficDays} days</span>
                      <strong>{trafficSources.data.total.toLocaleString()}</strong>
                    </div>
                    <div className="dashboard-traffic-chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={trafficChartData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                          <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            interval={trafficDays === 7 ? 0 : trafficDays === 30 ? 4 : 13}
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                          />
                          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }}
                            labelStyle={{ color: "var(--muted-foreground)" }}
                          />
                          <Bar dataKey="visits" name="Visits" fill="var(--dashboard-chart)" maxBarSize={44} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="dashboard-top-sources dashboard-top-sources-list">
                      <p>Top Sources</p>
                      {topTrafficSources.length ? topTrafficSources.slice(0, 2).map(source => (
                        <div key={`${source.category}-${source.source}`} className="dashboard-source-row">
                          <span>{source.source}</span><strong>{source.visits.toLocaleString()}</strong>
                        </div>
                      )) : <span className="text-muted-foreground">No source attribution available yet.</span>}
                    </div>
                    {trafficSources.data.campaigns.length > 0 && (
                      <div className="dashboard-top-sources">
                        <p>Top campaigns</p>
                        {trafficSources.data.campaigns.slice(0, 3).map((campaign, index) => (
                          <div key={`${campaign.campaign}-${campaign.source}-${index}`} className="dashboard-source-row">
                            <span className="min-w-0 truncate">{campaign.campaign}</span>
                            <span className="shrink-0 font-medium tabular-nums">{campaign.visits.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="dashboard-panel dashboard-latest-panel">
        <CardHeader className="dashboard-panel-header">
          <span className="dashboard-panel-icon"><Clock3 /></span>
          <div>
            <CardTitle>Latest Activity</CardTitle>
            <CardDescription>Recent items currently stored in your portfolio</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="dashboard-latest-content p-0">
          {latestActivity.length === 0 ? (
            <div className="px-6 pb-6 text-sm text-muted-foreground">No dated portfolio activity to show yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="dashboard-activity-table w-full min-w-[520px]">
                <thead>
                  <tr>
                  <th>Type</th>
                  <th>Item</th>
                  <th>Updated</th>
                  <th className="text-right">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {latestActivity.map(item => (
                    <tr key={item.id} className="border-b border-border/50 last:border-0">
                      <td className="dashboard-activity-type"><span>{item.type === "Certificate" ? <Award /> : item.type === "Message" ? <Mail /> : item.type === "Blog post" ? <FileText /> : <FolderGit2 />}</span>{item.type}</td>
                      <td className="max-w-[360px] truncate font-medium">{item.item}</td>
                      <td className="whitespace-nowrap text-muted-foreground">
                        {item.timestamp !== undefined ? new Date(item.timestamp).toLocaleDateString() : "Date unavailable"}
                      </td>
                      <td className="text-right">
                        <Button variant="outline" size="sm" className="dashboard-open-button" onClick={() => onNavigate(
                          item.type === "Project" ? "projects" :
                            item.type === "Blog post" ? "blog" :
                              item.type === "Certificate" ? "certificates" :
                                item.type === "Message" ? "messages" : "skills"
                        )}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function Admin() {
  const { user, isAuthenticated, loading } = useAuth({
    redirectOnUnauthenticated: true,
    redirectPath: "/login"
  });
  const { theme, toggleTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [projectView, setProjectView] = useState<"list" | "form">("list");
  const [projectSearch, setProjectSearch] = useState("");
  const [projectStatusFilter, setProjectStatusFilter] = useState("All Status");
  const [projectCategoryFilter, setProjectCategoryFilter] = useState("All Categories");
  const [projectSort, setProjectSort] = useState<"Latest First" | "Oldest First" | "Title A-Z">("Latest First");
  const [projectPage, setProjectPage] = useState(1);
  const [projectsPerPage, setProjectsPerPage] = useState(3);
  const projectsTableScrollRef = useRef<HTMLDivElement | null>(null);

  // Queries
  const { data: profile, refetch: refetchProfile } = trpc.portfolio.getProfile.useQuery();
  const { data: projects = [], refetch: refetchProjects } = trpc.portfolio.getAdminProjects.useQuery(undefined, { enabled: isAuthenticated });
  const { data: certificates = [], refetch: refetchCertificates } = trpc.portfolio.getCertificates.useQuery();
  const { data: blogPosts = [], refetch: refetchBlog } = trpc.portfolio.getBlogPosts.useQuery();
  const { data: messages = [] } = trpc.portfolio.getContactMessages.useQuery();
  const { data: skills = [], refetch: refetchSkills } = trpc.portfolio.getSkills.useQuery();

  const projectCounts = {
    total: projects.length,
    published: projects.filter(project => (project.status ?? "Published") === "Published").length,
    drafts: projects.filter(project => project.status === "Draft").length,
    archived: projects.filter(project => project.status === "Archived").length,
  };
  const normalizedProjectSearch = projectSearch.trim().toLowerCase();
  const filteredProjects = projects
    .filter(project => projectStatusFilter === "All Status" || (project.status ?? "Published") === projectStatusFilter)
    .filter(project => projectCategoryFilter === "All Categories" || project.category === projectCategoryFilter)
    .filter(project => !normalizedProjectSearch || [
      project.title,
      project.summary,
      project.category,
      project.technologies,
    ].some(value => value?.toLowerCase().includes(normalizedProjectSearch)))
    .sort((a, b) => {
      if (projectSort === "Title A-Z") return a.title.localeCompare(b.title);
      const aDate = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime() || 0;
      const bDate = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime() || 0;
      return projectSort === "Latest First" ? bDate - aDate : aDate - bDate;
    });
  const totalProjectPages = Math.max(1, Math.ceil(filteredProjects.length / projectsPerPage));
  const currentProjectPage = Math.min(projectPage, totalProjectPages);
  const paginatedProjects = filteredProjects.slice((currentProjectPage - 1) * projectsPerPage, currentProjectPage * projectsPerPage);

  useEffect(() => {
    if (activeSection !== "projects" || projectView !== "list") return;
    const tableScroll = projectsTableScrollRef.current;
    if (!tableScroll) return;

    const tableHeader = tableScroll.querySelector("thead");
    const updatePageSize = () => {
      const headerHeight = tableHeader?.getBoundingClientRect().height ?? 36;
      const availableHeight = tableScroll.clientHeight - headerHeight;
      const nextPageSize = Math.max(1, Math.floor(availableHeight / 72));
      setProjectsPerPage(current => current === nextPageSize ? current : nextPageSize);
    };

    updatePageSize();
    const observer = new ResizeObserver(updatePageSize);
    observer.observe(tableScroll);
    return () => observer.disconnect();
  }, [activeSection, projectView]);

  useEffect(() => {
    if (projectPage > totalProjectPages) setProjectPage(totalProjectPages);
  }, [projectPage, totalProjectPages]);

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchMatches = searchTerm
    ? [
        ...navigationItems
          .filter(item => item.label.toLowerCase().includes(searchTerm))
          .map(item => ({ id: `section-${item.value}`, label: item.label, detail: "Section", section: item.value })),
        ...[
          ...projects.map((item: any) => ({ id: `project-${item.id}`, label: item.title, detail: "Project", section: "projects" })),
          ...blogPosts.map((item: any) => ({ id: `blog-${item.id}`, label: item.title, detail: "Blog post", section: "blog" })),
          ...certificates.map((item: any) => ({ id: `certificate-${item.id}`, label: item.title, detail: "Certificate", section: "certificates" })),
          ...messages.map((item: any) => ({ id: `message-${item.id}`, label: item.subject || item.name, detail: "Message", section: "messages" })),
          ...skills.map((item: any) => ({ id: `skill-${item.id}`, label: item.name, detail: "Skill", section: "skills" })),
        ].filter(item => item.label?.toLowerCase().includes(searchTerm)),
      ].slice(0, 7)
    : [];
  const activeSectionLabel = navigationItems.find(item => item.value === activeSection)?.label ?? "Dashboard Overview";

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("admin-search")?.focus();
      }
    };

    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  // Profile form state
  const [profileName, setProfileName] = useState("");
  const [profileTitle, setProfileTitle] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [profileCvUrl, setProfileCvUrl] = useState("");
  const avatarUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [profileGithubUrl, setProfileGithubUrl] = useState("");
  const [profileLinkedinUrl, setProfileLinkedinUrl] = useState("");
  const [profileTwitterUrl, setProfileTwitterUrl] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [activeTheme, setActiveTheme] = useState<"devops" | "iot" | "fullstack">("devops");
  const [profileTab, setProfileTab] = useState<"personal" | "social" | "contact">("personal");

  useEffect(() => {
    if (profile) {
      const p = profile as any;
      setProfileName(p.name ?? "");
      setProfileTitle(p.title ?? "");
      setProfileBio(p.bio ?? "");
      setProfileAvatarUrl(p.avatarUrl ?? "");
      setProfileCvUrl(p.cvUrl ?? "");
      setProfileGithubUrl(p.githubUrl ?? "");
      setProfileLinkedinUrl(p.linkedinUrl ?? "");
      setProfileTwitterUrl(p.twitterUrl ?? "");
      setProfileEmail(p.email ?? "");
      setActiveTheme((p.activeTheme as "devops" | "iot" | "fullstack") ?? "devops");
    }
  }, [profile]);

  const updateProfile = trpc.portfolio.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile and active theme updated successfully!");
      refetchProfile();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });
  const savedProfile = profile as any;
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
  const discardProfileChanges = () => {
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
    setActiveTheme(savedProfile.activeTheme ?? "devops");
  };

  // Backup download mutation
  const downloadBackup = trpc.portfolio.downloadBackup.useMutation({
    onSuccess: (data: any) => {
      const backup = {
        exportedAt: data.exportedAt || new Date().toISOString(),
        version: data.version || "1.0.0",
        source: data.source || "supabase-postgresql",
        users: data.users || [],
        projects: data.projects || [],
        certificates: data.certificates || [],
        blogPosts: data.blogPosts || [],
        blogComments: data.blogComments || [],
        contactMessages: data.contactMessages || [],
        profileSettings: data.profileSettings || [],
        skills: data.skills || [],
      };

      const jsonString = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const fileName = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      const totalRecords =
        backup.users.length +
        backup.projects.length +
        backup.certificates.length +
        backup.blogPosts.length +
        backup.blogComments.length +
        backup.contactMessages.length +
        backup.profileSettings.length +
        backup.skills.length;

      toast.success(`Backup downloaded: ${fileName} (${totalRecords} records)`);
    },
    onError: (err: any) => toast.error(`Backup failed: ${err.message}`),
  });

  // Project form state
  const [projectId, setProjectId] = useState<number | undefined>();
  const [projectTitle, setProjectTitle] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [projectSummary, setProjectSummary] = useState("");
  const [projectCategory, setProjectCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");
  const [projectStatus, setProjectStatus] = useState<"Draft" | "Published" | "Archived">("Draft");
  const [projectImageUrl, setProjectImageUrl] = useState("");
  const [projectOriginalImageUrl, setProjectOriginalImageUrl] = useState("");
  const [projectTech, setProjectTech] = useState("");
  const [projectLiveUrl, setProjectLiveUrl] = useState("");
  const [projectGithubUrl, setProjectGithubUrl] = useState("");
  const [projectFeatured, setProjectFeatured] = useState(false);
  const [projectOrderIndex, setProjectOrderIndex] = useState(0);
  const [projectProblem, setProjectProblem] = useState("");
  const [projectArch, setProjectArch] = useState("");
  const [projectImpact, setProjectImpact] = useState("");

  const resetProjectForm = () => {
    setProjectId(undefined);
    setProjectTitle("");
    setProjectSlug("");
    setProjectSummary("");
    setProjectCategory("DevOps");
    setProjectStatus("Draft");
    setProjectImageUrl("");
    setProjectOriginalImageUrl("");
    setProjectTech("");
    setProjectLiveUrl("");
    setProjectGithubUrl("");
    setProjectFeatured(false);
    setProjectOrderIndex(0);
    setProjectProblem("");
    setProjectArch("");
    setProjectImpact("");
  };

  const startNewProject = () => {
    resetProjectForm();
    setProjectOrderIndex(projects.length);
    setProjectView("form");
  };

  const startEditingProject = (project: (typeof projects)[number]) => {
    setProjectId(project.id);
    setProjectTitle(project.title);
    setProjectSlug(project.slug);
    setProjectSummary(project.summary);
    setProjectCategory(project.category as "DevOps" | "IoT" | "Full Stack");
    setProjectStatus((project.status ?? "Published") as "Draft" | "Published" | "Archived");
    setProjectImageUrl(project.imageUrl);
    setProjectOriginalImageUrl(project.imageUrl);
    setProjectTech(project.technologies ?? "");
    setProjectLiveUrl(project.liveUrl ?? "");
    setProjectGithubUrl(project.githubUrl ?? "");
    setProjectFeatured(project.featured);
    setProjectOrderIndex(project.orderIndex);
    setProjectProblem(project.problem ?? "");
    setProjectArch(project.architecture ?? "");
    setProjectImpact(project.impact ?? "");
    setProjectView("form");
  };

  const upsertProject = trpc.portfolio.upsertProject.useMutation({
    onSuccess: result => {
      if (result.oldImageDeleteFailed) {
        toast.warning("Project saved, but Cloudinary could not delete the previous image.");
      } else {
        toast.success("Project saved successfully");
      }
      void refetchProjects();
      resetProjectForm();
      setProjectView("list");
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteProjectMedia = trpc.portfolio.deleteMediaByUrl.useMutation();

  const cancelProjectForm = async () => {
    const pendingImageUrl = projectImageUrl !== projectOriginalImageUrl ? projectImageUrl : "";
    resetProjectForm();
    setProjectView("list");
    if (!pendingImageUrl) return;
    try {
      const result = await deleteProjectMedia.mutateAsync({ url: pendingImageUrl });
      if ("reason" in result && result.reason === "error") {
        throw new Error("Cloudinary could not delete the unsaved image.");
      }
    } catch (error) {
      toast.error(`Could not remove the unsaved project image: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const deleteProject = trpc.portfolio.deleteProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      void refetchProjects();
    },
    onError: error => toast.error(`Error deleting project: ${error.message}`),
  });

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

  // Blog form state
  const [blogId, setBlogId] = useState<number | undefined>();
  const [blogTitle, setBlogTitle] = useState("");
  const [blogSlug, setBlogSlug] = useState("");
  const [blogSummary, setBlogSummary] = useState("");
  const [blogContent, setBlogContent] = useState("");
  const [blogCategory, setBlogCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");
  const [blogCoverImage, setBlogCoverImage] = useState("");
  const [blogReadTime, setBlogReadTime] = useState("5 min read");

  const resetBlogForm = () => {
    setBlogId(undefined);
    setBlogTitle("");
    setBlogSlug("");
    setBlogSummary("");
    setBlogContent("");
    setBlogCategory("DevOps");
    setBlogCoverImage("");
    setBlogReadTime("5 min read");
  };

  const upsertBlogPost = trpc.portfolio.upsertBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post saved successfully");
      refetchBlog();
      resetBlogForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteBlogPost = trpc.portfolio.deleteBlogPost.useMutation({
    onSuccess: () => {
      toast.success("Blog post deleted");
      refetchBlog();
    },
  });

  // Skills form state
  const [skillId, setSkillId] = useState<number | undefined>();
  const [skillName, setSkillName] = useState("");
  const [skillLevel, setSkillLevel] = useState("Expert");
  const [skillDescription, setSkillDescription] = useState("");
  const [skillCategory, setSkillCategory] = useState<"DevOps" | "IoT" | "Full Stack">("DevOps");

  const resetSkillForm = () => {
    setSkillId(undefined);
    setSkillName("");
    setSkillLevel("Expert");
    setSkillDescription("");
    setSkillCategory("DevOps");
  };

  const upsertSkill = trpc.portfolio.upsertSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill saved successfully");
      refetchSkills();
      resetSkillForm();
    },
    onError: (err: any) => toast.error(`Error: ${err.message}`),
  });

  const deleteSkill = trpc.portfolio.deleteSkill.useMutation({
    onSuccess: () => {
      toast.success("Skill deleted");
      refetchSkills();
    },
  });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center font-mono text-sm text-muted-foreground">Verifying access...</div>;
  }

  if (!isAuthenticated || user?.role !== 'admin') {
    return null;
  }

  return (
    <div className="admin-panel min-h-screen overflow-x-hidden bg-background text-foreground">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside className={`admin-sidebar admin-dashboard-sidebar fixed inset-y-0 left-0 z-50 flex w-[216px] flex-col overflow-hidden border-r border-border/80 bg-card transition-transform duration-200 lg:w-[216px] ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"} ${sidebarCollapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}>
        <div className={`flex h-[52px] shrink-0 items-center border-b border-border/70 px-3 ${sidebarCollapsed ? "lg:justify-center lg:px-2" : "justify-between"}`}>
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div className={sidebarCollapsed ? "lg:hidden" : ""}>
              <p className="whitespace-nowrap text-base font-semibold tracking-tight">Portfolio Admin</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="admin-sidebar-nav flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          {navigationItems.map(item => {
            const Icon = item.icon;
            const isActive = activeSection === item.value;
            return (
              <div key={item.value}>
                {(item.value === "overview" || item.value === "profile") && (
                  <p className={`px-3 pb-2 pt-4 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                    {item.value === "overview" ? "Overview" : "Content management"}
                  </p>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    setActiveSection(item.value);
                    setMobileMenuOpen(false);
                  }}
                  className={`h-10 w-full justify-start gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""} ${isActive ? "bg-sky-500/10 text-sky-400 hover:bg-sky-500/15 hover:text-sky-300" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className={`min-w-0 truncate ${sidebarCollapsed ? "lg:hidden" : ""}`}>{item.label === "Dashboard Overview" ? "Dashboard" : item.label}</span>
                  {item.value === "messages" && (
                    <span className={`ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] tabular-nums text-secondary-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`}>
                      {messages.length}
                    </span>
                  )}
                </Button>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border/70 p-3">
          <Button type="button" variant="ghost" asChild className={`w-full justify-start gap-3 text-muted-foreground ${sidebarCollapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <Link href="/">
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className={sidebarCollapsed ? "lg:hidden" : ""}>Back to portfolio</span>
            </Link>
          </Button>
          <div className={`mt-3 flex items-center gap-3 rounded-lg bg-background/70 p-2 ${sidebarCollapsed ? "lg:justify-center lg:bg-transparent lg:p-0" : ""}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold">
              {(profile as any)?.avatarUrl ? (
                <img src={(profile as any).avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profileName || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
            <div className={`min-w-0 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-xs font-medium">{profileName || user?.name || "Portfolio owner"}</p>
              <p className="truncate text-[11px] text-muted-foreground">Admin · Portfolio</p>
            </div>
            <span className={`ml-auto rounded-md p-1 text-muted-foreground ${sidebarCollapsed ? "lg:hidden" : ""}`} aria-hidden="true">
              <MoreHorizontal className="h-4 w-4" />
            </span>
          </div>
        </div>
      </aside>

      <div className={`min-h-screen transition-[padding] duration-200 ${sidebarCollapsed ? "lg:pl-0" : "lg:pl-[216px]"}`}>
        <header className={`admin-topbar admin-dashboard-topbar admin-mobile-topbar fixed inset-x-0 top-0 z-30 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur-xl transition-[left] duration-200 ${sidebarCollapsed ? "lg:left-0" : "lg:left-[216px]"}`}>
          <div className="flex min-h-[52px] flex-wrap items-center gap-3 px-4 py-1 md:gap-4 md:px-4">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 focus-visible:ring-2 focus-visible:ring-sky-500/50"
              aria-label="Toggle navigation menu"
              aria-expanded={window.matchMedia("(min-width: 1024px)").matches ? !sidebarCollapsed : mobileMenuOpen}
              title="Toggle navigation menu"
              onClick={() => {
                if (window.matchMedia("(min-width: 1024px)").matches) {
                  setSidebarCollapsed(value => !value);
                } else {
                  setMobileMenuOpen(value => !value);
                }
              }}
            >
              {window.matchMedia("(min-width: 1024px)").matches
                ? sidebarCollapsed
                  ? <Menu className="h-6 w-6" />
                  : <PanelLeftClose className="h-6 w-6" />
                : mobileMenuOpen
                  ? <X className="h-6 w-6" />
                  : <Menu className="h-6 w-6" />}
            </Button>
            <div className="hidden min-w-0 flex-1 pl-1">
              <p className="truncate text-sm font-semibold tracking-tight text-foreground">Admin panel</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Manage your portfolio content</p>
            </div>
            <div className="relative order-last w-full pb-1 sm:order-none sm:w-56 sm:pb-0 lg:w-[19rem] xl:w-[25rem]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="admin-search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search in admin panel..."
                aria-label="Search portfolio content"
                className="h-9 rounded-xl border-border bg-card pl-11 pr-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-sky-500/60 focus-visible:ring-2 focus-visible:ring-sky-500/20"
              />
              {searchTerm && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
                  {searchMatches.length ? searchMatches.map(match => (
                    <button
                      key={match.id}
                      type="button"
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      onClick={() => {
                        setActiveSection(match.section);
                        setSearchQuery("");
                      }}
                    >
                      <span className="min-w-0 truncate text-sm">{match.label}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{match.detail}</span>
                    </button>
                  )) : (
                    <p className="px-3 py-3 text-sm text-muted-foreground">No matching sections or content.</p>
                  )}
                </div>
              )}
            </div>
            <div className="min-w-4 flex-1" aria-hidden="true" />
            <div className="hidden h-9 items-center gap-2 rounded-xl border border-emerald-600/20 bg-emerald-500/10 px-3.5 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300 sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
              <span className="text-xs font-semibold">Authenticated Owner Mode</span>
            </div>
            <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
            <span
              role="img"
              aria-label="Notifications"
              title="Notifications"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground shadow-sm"
            >
              <Bell className="h-6 w-6" />
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => toggleTheme?.()}
              className="h-9 w-9 shrink-0 rounded-xl border-border bg-card text-foreground shadow-sm transition-colors hover:border-amber-500/40 hover:bg-amber-500/10 focus-visible:ring-2 focus-visible:ring-amber-500/40"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun className="h-6 w-6 text-amber-400" /> : <Moon className="h-6 w-6 text-slate-700 dark:text-slate-200" />}
            </Button>
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-sm font-semibold text-secondary-foreground shadow-sm ring-1 ring-border sm:flex">
              {(profile as any)?.avatarUrl ? (
                <img src={(profile as any).avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profileName || user?.name || "O").charAt(0).toUpperCase()
              )}
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full px-4 pb-6 text-lg md:px-7 md:pb-8 [&_input]:text-lg [&_label]:text-base [&_select]:text-lg [&_td]:text-base [&_textarea]:text-lg [&_th]:text-base ${activeSection === "profile" ? "admin-profile-main min-h-dvh max-w-none pb-3 pt-[5.5rem] md:pl-[17px] md:pr-0 md:pb-3 md:pt-[3.75rem]" : activeSection === "overview" ? "admin-dashboard-main max-w-none px-3 pb-3 pt-[60px] md:px-4" : activeSection === "audit" ? "max-w-none pt-[84px]" : activeSection === "projects" ? "admin-projects-main min-h-[calc(100dvh-3.25rem)] max-w-none pt-[4rem] pb-4 md:px-5" : "max-w-[1600px] pt-[5.25rem]"}`}
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
            if (activeSection === "audit" || !window.matchMedia("(min-width: 1024px)").matches) return;
            setSidebarCollapsed(true);
          }}
        >
          {activeSection !== "overview" && activeSection !== "profile" && activeSection !== "audit" && activeSection !== "projects" && (
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight">{activeSectionLabel}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Manage and update your portfolio {activeSection === "database" ? "data" : activeSection}.</p>
            </div>
          )}
          <Tabs value={activeSection} onValueChange={setActiveSection} className={activeSection === "profile" || activeSection === "overview" || activeSection === "projects" ? "flex min-h-0 flex-1 flex-col" : "w-full"}>
            <TabsContent value="overview" className="mt-0 flex min-h-0 flex-1 flex-col">
              <DashboardOverview
                projects={projects}
                blogPosts={blogPosts}
                certificates={certificates}
                messages={messages}
                skills={skills}
                onNavigate={setActiveSection}
              />
            </TabsContent>

          {/* --- SKILLS TAB --- */}
          <TabsContent value="skills" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>{skillId ? "Edit Skill" : "Add New Skill"}</CardTitle>
                    <CardDescription>Add technical competencies to your Interactive Skill Matrix.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      upsertSkill.mutate({
                        id: skillId,
                        name: skillName,
                        level: skillLevel,
                        description: skillDescription,
                        category: skillCategory as any,
                      });
                    }} className="space-y-4">
                      
                      <div className="space-y-2">
                        <Label>Skill Name</Label>
                        <Input value={skillName} onChange={e => setSkillName(e.target.value)} required placeholder="e.g. Kubernetes & EKS" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Proficiency Level</Label>
                          <Input value={skillLevel} onChange={e => setSkillLevel(e.target.value)} required placeholder="e.g. Expert" />
                        </div>
                        <div className="space-y-2">
                          <Label>Category</Label>
                          <Select value={skillCategory} onValueChange={(val: any) => setSkillCategory(val)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="DevOps">Cloud & DevOps</SelectItem>
                              <SelectItem value="IoT">IoT & Embedded</SelectItem>
                              <SelectItem value="Full Stack">Full Stack</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Short Description</Label>
                        <Textarea 
                          value={skillDescription} 
                          onChange={e => setSkillDescription(e.target.value)} 
                          required 
                          rows={2}
                          placeholder="e.g. Multi-cluster service mesh, custom controllers..."
                        />
                      </div>

                      <div className="flex gap-3 pt-4">
                        <Button type="submit" disabled={upsertSkill.isPending} className="flex-1">
                          {skillId ? "Update Skill" : "Create Skill"}
                        </Button>
                        {skillId && (
                          <Button type="button" variant="outline" onClick={resetSkillForm}>Cancel</Button>
                        )}
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <div className="lg:col-span-2 space-y-4">
                <h3 className="font-serif font-bold text-xl mb-4">Existing Skills</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {skills.map((s: any) => (
                    <div key={s.id} className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-mono px-2 py-1 bg-secondary rounded-full">{s.category}</span>
                          <span className="text-xs font-mono text-muted-foreground">{s.level}</span>
                        </div>
                        <h4 className="font-bold">{s.name}</h4>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
                      </div>
                      <div className="flex gap-2 mt-4 pt-4 border-t border-border">
                        <Button variant="outline" size="sm" className="flex-1 text-xs h-8" onClick={() => {
                          setSkillId(s.id);
                          setSkillName(s.name);
                          setSkillLevel(s.level);
                          setSkillDescription(s.description);
                          setSkillCategory(s.category as any);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}>Edit</Button>
                        <Button variant="destructive" size="sm" className="h-8" onClick={() => {
                          if (confirm("Delete this skill?")) deleteSkill.mutate({ id: s.id });
                        }}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {skills.length === 0 && (
                    <div className="col-span-full py-12 text-center text-muted-foreground border border-dashed border-border rounded-xl">
                      No skills found. Add your first skill using the form.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          {/* --- PROFILE & THEME SETTINGS TAB --- */}
          <TabsContent value="profile" className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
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
          </TabsContent>

          {/* --- PROJECTS TAB --- */}
          <TabsContent value="projects" className="projects-admin mt-0 flex min-h-0 flex-1 flex-col">
            {projectView === "list" ? (
              <>
                <div className="projects-breadcrumb">
                  <HomeIcon />
                  <ChevronRight />
                  <span>Projects</span>
                </div>
                <div className="projects-page-heading">
                  <div className="projects-heading-title">
                    <span className="projects-heading-icon"><FolderGit2 /></span>
                    <div><h1>Projects</h1><p>Manage and update your portfolio projects.</p></div>
                  </div>
                  <Button type="button" className="projects-primary-button" onClick={startNewProject}><Plus /> Add New Project</Button>
                </div>

                <div className="projects-stats-grid">
                  <div className="projects-stat-card"><span><FolderGit2 /></span><strong>{projectCounts.total}</strong><small>Total Projects</small></div>
                  <div className="projects-stat-card"><span><Check /></span><strong>{projectCounts.published}</strong><small>Published</small></div>
                  <div className="projects-stat-card"><span><Pencil /></span><strong>{projectCounts.drafts}</strong><small>Drafts</small></div>
                  <div className="projects-stat-card"><span><BriefcaseBusiness /></span><strong>{projectCounts.archived}</strong><small>Archived</small></div>
                </div>

                <div className="projects-toolbar">
                  <div className="projects-search">
                    <Search />
                    <Input value={projectSearch} onChange={event => { setProjectSearch(event.target.value); setProjectPage(1); }} placeholder="Search projects by title, technology, or keyword..." aria-label="Search projects" />
                  </div>
                  <label className="projects-filter"><Filter /><Select value={projectStatusFilter} onValueChange={value => { setProjectStatusFilter(value); setProjectPage(1); }}>
                    <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger><SelectContent>
                      <SelectItem value="All Status">All Status</SelectItem><SelectItem value="Published">Published</SelectItem><SelectItem value="Draft">Draft</SelectItem><SelectItem value="Archived">Archived</SelectItem>
                    </SelectContent>
                  </Select></label>
                  <label className="projects-filter"><Tag /><Select value={projectCategoryFilter} onValueChange={value => { setProjectCategoryFilter(value); setProjectPage(1); }}>
                    <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger><SelectContent>
                      <SelectItem value="All Categories">All Categories</SelectItem><SelectItem value="DevOps">DevOps</SelectItem><SelectItem value="IoT">IoT</SelectItem><SelectItem value="Full Stack">Full Stack</SelectItem>
                    </SelectContent>
                  </Select></label>
                  <label className="projects-filter projects-sort"><Activity /><Select value={projectSort} onValueChange={value => setProjectSort(value as typeof projectSort)}>
                    <SelectTrigger aria-label="Sort projects"><SelectValue /></SelectTrigger><SelectContent>
                      <SelectItem value="Latest First">Latest First</SelectItem><SelectItem value="Oldest First">Oldest First</SelectItem><SelectItem value="Title A-Z">Title A-Z</SelectItem>
                    </SelectContent>
                  </Select></label>
                </div>

                <div className="projects-table-panel">
                  <div ref={projectsTableScrollRef} className="projects-table-scroll">
                    <table className="projects-table">
                      <thead><tr><th>#</th><th>Project</th><th>Category</th><th>Technologies</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
                      <tbody>
                        {paginatedProjects.map((project, index) => {
                          const technologies = (project.technologies ?? "").split(",").map(value => value.trim()).filter(Boolean);
                          const status = project.status ?? "Published";
                          return (
                            <tr key={project.id}>
                              <td className="projects-row-number">{(currentProjectPage - 1) * projectsPerPage + index + 1}</td>
                              <td><div className="projects-table-project">
                                <span className="projects-row-image">{project.imageUrl ? <img src={project.imageUrl} alt="" /> : <ImageIcon />}</span>
                                <span className="projects-project-copy"><strong>{project.title}</strong><small>{project.summary || "No description provided."}</small></span>
                              </div></td>
                              <td><span className="projects-category-pill"><Tag />{project.category}</span></td>
                              <td><div className="projects-tech-list">{technologies.slice(0, 3).map(technology => <span key={technology}>{technology}</span>)}{technologies.length > 3 && <span>+{technologies.length - 3}</span>}{!technologies.length && <span className="projects-empty-value">—</span>}</div></td>
                              <td><span className={`projects-status-pill projects-status-${status.toLowerCase()}`}>{status === "Published" && <Check />}{status}</span></td>
                              <td>{project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "—"}</td>
                              <td><div className="projects-row-actions">
                                <Button type="button" variant="outline" size="icon" aria-label={`Preview ${project.title}`} title="Open project" disabled={!project.liveUrl && !project.githubUrl} onClick={() => {
                                  const url = project.liveUrl || project.githubUrl;
                                  if (url) window.open(url, "_blank", "noopener,noreferrer");
                                }}><Eye /></Button>
                                <Button type="button" variant="outline" size="icon" aria-label={`Edit ${project.title}`} title="Edit project" onClick={() => startEditingProject(project)}><Pencil /></Button>
                                <Button type="button" variant="outline" size="icon" aria-label={`Delete ${project.title}`} title="Delete project" onClick={() => {
                                  if (window.confirm(`Delete "${project.title}"? This cannot be undone.`)) deleteProject.mutate({ id: project.id });
                                }}><Trash2 /></Button>
                              </div></td>
                            </tr>
                          );
                        })}
                        {!paginatedProjects.length && <tr><td colSpan={7} className="projects-empty-row">{projects.length ? "No projects match these filters." : "No projects yet. Add your first project to get started."}</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className="projects-table-footer">
                    <span>Showing {filteredProjects.length ? (currentProjectPage - 1) * projectsPerPage + 1 : 0}–{Math.min(currentProjectPage * projectsPerPage, filteredProjects.length)} of {filteredProjects.length} projects</span>
                    <div className="projects-pagination">
                      <Button type="button" variant="outline" size="icon" aria-label="Previous page" disabled={currentProjectPage <= 1} onClick={() => setProjectPage(page => Math.max(1, page - 1))}><ChevronLeft /></Button>
                      {Array.from({ length: totalProjectPages }, (_, index) => index + 1).map(page => <Button key={page} type="button" variant="outline" className={page === currentProjectPage ? "is-current" : ""} onClick={() => setProjectPage(page)}>{page}</Button>)}
                      <Button type="button" variant="outline" size="icon" aria-label="Next page" disabled={currentProjectPage >= totalProjectPages} onClick={() => setProjectPage(page => Math.min(totalProjectPages, page + 1))}><ChevronRight /></Button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="projects-breadcrumb">
                  <button type="button" onClick={() => setProjectView("list")}><HomeIcon /><span>Projects</span></button>
                  <ChevronRight /><span>{projectId ? "Edit Project" : "Add New Project"}</span>
                </div>
                <div className="projects-form-heading">
                  <span className="projects-heading-icon"><FolderPlus /></span>
                  <div><h1>{projectId ? "Edit Project" : "Add New Project"}</h1><p>{projectId ? "Update project information and preview your changes." : "Create a new project for your portfolio."}</p></div>
                </div>
                <div className="projects-editor-grid">
                  <form className="projects-form-panel" onSubmit={event => {
                    event.preventDefault();
                    const generatedSlug = projectTitle.trim()
                      .toLowerCase()
                      .normalize("NFKD")
                      .replace(/[\u0300-\u036f]/g, "")
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "");
                    const slug = projectSlug.trim() || generatedSlug || `project-${Date.now()}`;
                    if (!projectTitle.trim() || !projectSummary.trim() || !projectTech.trim()) {
                      toast.error("Complete the required project fields before saving.");
                      return;
                    }
                    upsertProject.mutate({
                      id: projectId,
                      title: projectTitle.trim(),
                      slug,
                      summary: projectSummary.trim(),
                      category: projectCategory,
                      status: projectStatus,
                      imageUrl: projectImageUrl,
                      technologies: projectTech,
                      liveUrl: projectLiveUrl,
                      githubUrl: projectGithubUrl,
                      featured: projectFeatured,
                      orderIndex: projectOrderIndex,
                      problem: projectProblem,
                      architecture: projectArch,
                      impact: projectImpact,
                    });
                  }}>
                    <div className="projects-form-panel-heading"><FileText /><h2>Project Information</h2></div>
                    <div className="projects-form-fields">
                      <div className="projects-field"><Label htmlFor="project-title">Project Title *</Label><Input id="project-title" value={projectTitle} onChange={event => setProjectTitle(event.target.value)} placeholder="Enter project title" maxLength={255} required /></div>
                      <div className="projects-field"><Label htmlFor="project-category">Category *</Label><Select value={projectCategory} onValueChange={value => setProjectCategory(value as typeof projectCategory)}>
                        <SelectTrigger id="project-category"><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent><SelectItem value="DevOps">DevOps</SelectItem><SelectItem value="IoT">IoT</SelectItem><SelectItem value="Full Stack">Full Stack</SelectItem></SelectContent>
                      </Select></div>
                      <div className="projects-field projects-field-full"><Label htmlFor="project-summary">Description *</Label><Textarea id="project-summary" value={projectSummary} onChange={event => setProjectSummary(event.target.value)} placeholder="Write a short description of the project..." maxLength={500} required /><small className="projects-character-count">{projectSummary.length} / 500</small></div>
                      <div className="projects-field projects-field-tech"><Label htmlFor="project-technologies">Technologies *</Label><Input id="project-technologies" value={projectTech} onChange={event => setProjectTech(event.target.value)} placeholder="e.g., React, Node.js, MySQL" required /><small>Enter technologies separated by commas (e.g., React, Express, MongoDB)</small></div>
                      <div className="projects-field"><Label htmlFor="project-status">Status *</Label><Select value={projectStatus} onValueChange={value => setProjectStatus(value as typeof projectStatus)}>
                        <SelectTrigger id="project-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Draft">Draft</SelectItem><SelectItem value="Published">Published</SelectItem><SelectItem value="Archived">Archived</SelectItem></SelectContent>
                      </Select></div>
                      <div className="projects-field projects-field-full"><Label htmlFor="project-live-url">Project URL (Optional)</Label><Input id="project-live-url" type="url" value={projectLiveUrl} onChange={event => setProjectLiveUrl(event.target.value)} placeholder="https://your-project-link.com" /></div>
                      <div className="projects-field projects-field-full"><Label>Project Image (Optional)</Label><MediaUploadInput value={projectImageUrl} onChange={setProjectImageUrl} folder="projects" accept="image/jpeg,image/png,image/webp" buttonLabel="Upload project image" dropzone cropImage originalValue={projectOriginalImageUrl} cropAspectRatio={16 / 9} circleCrop={false} cropOutputSizes={[640, 1280, 1920]} /></div>
                      <details className="projects-advanced-fields projects-field-full">
                        <summary>Additional project details</summary>
                        <div className="projects-advanced-grid">
                          <div className="projects-field projects-field-full"><Label htmlFor="project-slug">Project Slug</Label><Input id="project-slug" value={projectSlug} onChange={event => setProjectSlug(event.target.value)} placeholder="Auto-generated from title" /></div>
                          <div className="projects-field projects-field-full"><Label htmlFor="project-github-url">GitHub URL (Optional)</Label><Input id="project-github-url" type="url" value={projectGithubUrl} onChange={event => setProjectGithubUrl(event.target.value)} placeholder="https://github.com/..." /></div>
                          <div className="projects-field projects-field-full"><Label htmlFor="project-problem">Problem (Case Study)</Label><Textarea id="project-problem" value={projectProblem} onChange={event => setProjectProblem(event.target.value)} /></div>
                          <div className="projects-field projects-field-full"><Label htmlFor="project-architecture">Architecture (Case Study)</Label><Textarea id="project-architecture" value={projectArch} onChange={event => setProjectArch(event.target.value)} /></div>
                          <div className="projects-field projects-field-full"><Label htmlFor="project-impact">Impact (Case Study)</Label><Textarea id="project-impact" value={projectImpact} onChange={event => setProjectImpact(event.target.value)} /></div>
                          <label className="projects-featured-toggle"><input type="checkbox" checked={projectFeatured} onChange={event => setProjectFeatured(event.target.checked)} />Featured project</label>
                        </div>
                      </details>
                    </div>
                    <div className="projects-form-actions">
                      <Button type="button" variant="outline" onClick={() => void cancelProjectForm()}>Cancel</Button>
                      <Button type="submit" className="projects-primary-button" disabled={upsertProject.isPending}><Upload />{upsertProject.isPending ? "Saving..." : "Save Project"}</Button>
                    </div>
                  </form>
                  <aside className="projects-preview-panel">
                    <div className="projects-preview-heading"><Eye /><div><h2>Project Preview</h2><p>A live preview of how your project will look.</p></div></div>
                    <div className="projects-preview-content">
                      <div className="projects-preview-image">{projectImageUrl ? <img src={projectImageUrl} alt="Project preview" /> : <ImagePlus />}</div>
                      <h3>{projectTitle || "Project Title"}</h3>
                      <div className="projects-preview-meta"><span><Tag />{projectCategory || "Category"}</span><span className={`projects-status-pill projects-status-${projectStatus.toLowerCase()}`}>{projectStatus}</span></div>
                      <p className="projects-preview-description">{projectSummary || "Project description will appear here..."}</p>
                      <div className="projects-preview-tech">{(projectTech ? projectTech.split(",").map(value => value.trim()).filter(Boolean) : ["Tech 1", "Tech 2", "Tech 3"]).slice(0, 5).map((technology, index) => <span key={`${technology}-${index}`}>{technology}</span>)}</div>
                      <a className="projects-preview-link" href={projectLiveUrl || projectGithubUrl || undefined} target="_blank" rel="noreferrer" aria-disabled={!projectLiveUrl && !projectGithubUrl} onClick={event => { if (!projectLiveUrl && !projectGithubUrl) event.preventDefault(); }}><ExternalLink />View Project</a>
                    </div>
                  </aside>
                </div>
              </>
            )}
          </TabsContent>

          {/* --- CERTIFICATES TAB --- */}
          <TabsContent value="certificates" className="space-y-6">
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
          </TabsContent>

          {/* --- BLOG POSTS TAB --- */}
          <TabsContent value="blog" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>{blogId ? "Edit Blog Post" : "Create Blog Post"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    upsertBlogPost.mutate({
                      id: blogId,
                      title: blogTitle,
                      slug: blogSlug || blogTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                      summary: blogSummary,
                      content: blogContent,
                      category: blogCategory,
                      tags: blogCategory,
                      coverImage: blogCoverImage || undefined,
                      readTime: blogReadTime,
                    });
                  }} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Title</Label>
                      <Input value={blogTitle} onChange={e => setBlogTitle(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Slug</Label>
                      <Input value={blogSlug} onChange={e => setBlogSlug(e.target.value)} placeholder="auto-generated-slug" />
                    </div>
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={blogCategory} onValueChange={(val: any) => setBlogCategory(val)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DevOps">DevOps</SelectItem>
                          <SelectItem value="IoT">IoT</SelectItem>
                          <SelectItem value="Full Stack">Full Stack</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Cover Image URL</Label>
                      <MediaUploadInput value={blogCoverImage} onChange={setBlogCoverImage} folder="blog" accept="image/*" placeholder="https://images.unsplash.com/..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Read Time</Label>
                      <Input value={blogReadTime} onChange={e => setBlogReadTime(e.target.value)} placeholder="5 min read" required />
                    </div>
                    <div className="space-y-2">
                      <Label>Summary</Label>
                      <Textarea value={blogSummary} onChange={e => setBlogSummary(e.target.value)} required />
                    </div>
                    <div className="space-y-2">
                      <Label>Content (Markdown supported)</Label>
                      <Textarea className="min-h-[150px]" value={blogContent} onChange={e => setBlogContent(e.target.value)} required />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button type="submit" className="flex-1">{blogId ? "Update" : "Publish"}</Button>
                      {blogId && <Button type="button" variant="outline" onClick={resetBlogForm}>Cancel</Button>}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Existing Blog Posts</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {blogPosts.map((b: any) => (
                      <div key={b.id} className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{b.title}</span>
                            <span className="text-xs px-2 py-0.5 rounded bg-secondary font-mono">{b.category}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{b.summary}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="outline" onClick={() => {
                            setBlogId(b.id);
                            setBlogTitle(b.title);
                            setBlogSlug(b.slug);
                            setBlogSummary(b.summary);
                            setBlogContent(b.content);
                            setBlogCategory(b.category);
                            setBlogCoverImage(b.coverImage || "");
                            setBlogReadTime(b.readTime);
                          }}>Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteBlogPost.mutate({ id: b.id })}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* --- MESSAGES TAB --- */}
          <TabsContent value="messages" className="space-y-6">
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
          </TabsContent>

          <TabsContent value="audit" className="space-y-6">
            <AuditLogPanel />
          </TabsContent>

          {/* --- DATABASE BACKUP TAB --- */}
          <TabsContent value="database" className="space-y-6">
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
                      onClick={() => downloadBackup.mutate()}
                      disabled={downloadBackup.isPending}
                      className="w-full flex items-center justify-center gap-2"
                      variant="default"
                    >
                      <Download className="w-4 h-4" />
                      {downloadBackup.isPending ? "Preparing Backup..." : "Download Full Backup (JSON)"}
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
          </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}
