import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { getFriendlyErrorMessage } from "@/lib/friendlyError";
import { Link2, Trash2, Upload } from "lucide-react";
import { AvatarCropDialog } from "./AvatarCropDialog";

export type MediaFolder = "profile" | "cv" | "projects" | "certificates" | "blog" | "blog_attachments" | "message_attachments";

export const MediaUploadInput = ({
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
  cropTitle,
  cropDescription,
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
  cropTitle?: string;
  cropDescription?: string;
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [fileToCrop, setFileToCrop] = useState<File | null>(null);
  const getSignature = trpc.portfolio.getMediaUploadSignature.useMutation();
  const deleteMedia = trpc.portfolio.deleteMediaByUrl.useMutation();

  const uploadFile = async (file: File) => {
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error("File is too large (max 25 MB). Please compress or resize it first.");
      return;
    }

    setIsUploading(true);
    try {
      const attemptUpload = async () => {
        const sig = await getSignature.mutateAsync({ folder });
        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", sig.apiKey);
        formData.append("timestamp", String(sig.timestamp));
        formData.append("signature", sig.signature);
        formData.append("folder", sig.folder);

        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
        try {
          const res = await fetch(
            `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
            {
              method: "POST",
              body: formData,
              signal: controller.signal,
            }
          );
          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody?.error?.message || "Cloudinary upload failed");
          }
          return { data: await res.json(), sig };
        } finally {
          window.clearTimeout(timeoutId);
        }
      };

      let result: Awaited<ReturnType<typeof attemptUpload>>;
      try {
        result = await attemptUpload();
      } catch {
        // Retry once with a freshly signed timestamp in case of transient network glitch
        result = await attemptUpload();
      }

      const { data, sig } = result;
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
    } catch (error: unknown) {
      toast.error(getFriendlyErrorMessage(error, "Could not upload file. Please try again."));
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
    } catch (error: unknown) {
      toast.error(getFriendlyErrorMessage(error, "Could not remove media."));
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
          title={cropTitle ?? (circleCrop ? "Crop profile picture" : "Crop project image")}
          description={cropDescription ?? (circleCrop
            ? "Move the image to position it in the circle, adjust the zoom, and choose the output resolution."
            : "Move the image to frame a 16:9 cover, adjust the zoom, and choose the output size.")}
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
