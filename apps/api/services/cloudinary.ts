import { v2 as cloudinary } from "cloudinary";

export const MEDIA_FOLDERS = ["profile", "cv", "projects", "certificates", "blog", "blog_attachments", "message_attachments"] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const baseFolder = (process.env.CLOUDINARY_FOLDER || "portfolio").replace(/^\/+|\/+$/g, "");

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  return { cloudName, apiKey, apiSecret, baseFolder };
}

/**
 * Generates a short-lived signature for direct browser-to-Cloudinary uploads.
 */
export function createUploadSignature(folder: MediaFolder) {
  const { cloudName, apiKey, apiSecret, baseFolder } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const targetFolder = `${baseFolder}/${folder}`;

  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder: targetFolder },
    apiSecret
  );

  return {
    signature,
    timestamp,
    cloudName,
    apiKey,
    folder: targetFolder,
  };
}

export type CloudinaryMediaItem = {
  publicId: string;
  folder: string;
  filename: string;
  resourceType: "image" | "raw" | "video";
  bytes: number;
  format: string;
  url: string;
};

export type MediaFolderSummary = {
  name: string;
  label: string;
  count: number;
  totalBytes: number;
  items: CloudinaryMediaItem[];
};

const SAFE_FOLDER_PATTERN = /^[a-z0-9_-]{1,64}$/i;

export function isValidMediaFolder(folder: string): boolean {
  return SAFE_FOLDER_PATTERN.test(folder);
}

export function formatMediaFolderLabel(name: string): string {
  if (name.toLowerCase() === "cv") return "CV";
  return name
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Dynamically discovers all subfolders and media assets under CLOUDINARY_FOLDER
 * across image, raw, and video resource types. Automatically reflects added or removed folders.
 */
export async function listCloudinaryMedia(): Promise<{
  configured: boolean;
  items: CloudinaryMediaItem[];
  folders: MediaFolderSummary[];
  totalBytes: number;
}> {
  if (
    !process.env.CLOUDINARY_CLOUD_NAME?.trim() ||
    !process.env.CLOUDINARY_API_KEY?.trim() ||
    !process.env.CLOUDINARY_API_SECRET?.trim()
  ) {
    return { configured: false, items: [], folders: [], totalBytes: 0 };
  }

  const { baseFolder } = getCloudinaryConfig();
  const prefix = `${baseFolder}/`;
  const resourceTypes: Array<"image" | "raw" | "video"> = ["image", "raw", "video"];
  const folderMap = new Map<string, CloudinaryMediaItem[]>();

  // 1. Discover all explicit subfolders (even if currently empty)
  try {
    const sub = await cloudinary.api.sub_folders(baseFolder);
    const list = Array.isArray(sub?.folders) ? sub.folders : [];
    for (const f of list) {
      const name = typeof f?.name === "string" ? f.name.trim() : "";
      if (name && SAFE_FOLDER_PATTERN.test(name) && !folderMap.has(name)) {
        folderMap.set(name, []);
      }
    }
  } catch (err) {
    console.warn("[Media] Could not list subfolders:", err);
  }

  // 2. Fetch all assets under <baseFolder>/ across image, raw, and video
  const items: CloudinaryMediaItem[] = [];
  for (const resourceType of resourceTypes) {
    try {
      const res = await cloudinary.api.resources({
        type: "upload",
        prefix,
        resource_type: resourceType,
        max_results: 500,
      });
      const resources = Array.isArray(res?.resources) ? res.resources : [];
      for (const r of resources) {
        const fullPublicId = String(r.public_id ?? "");
        if (!fullPublicId.startsWith(prefix)) continue;
        const rel = fullPublicId.slice(prefix.length);
        const slashIdx = rel.indexOf("/");
        if (slashIdx === -1) continue;
        const folder = rel.slice(0, slashIdx);
        if (!SAFE_FOLDER_PATTERN.test(folder)) continue;
        const leafId = rel.slice(slashIdx + 1);
        const format = typeof r.format === "string" ? r.format : "";
        const filename =
          resourceType === "raw" || !format || leafId.endsWith(`.${format}`)
            ? leafId
            : `${leafId}.${format}`;
        const encodedFile = filename.split("/").map(encodeURIComponent).join("/");
        const rtQuery = resourceType === "image" ? "" : `?rt=${resourceType}`;
        const url = `/media/${encodeURIComponent(folder)}/${encodedFile}${rtQuery}`;
        const entry: CloudinaryMediaItem = {
          publicId: leafId,
          folder,
          filename,
          resourceType,
          bytes: Number(r.bytes ?? 0),
          format,
          url,
        };
        items.push(entry);
        const existing = folderMap.get(folder) ?? [];
        existing.push(entry);
        folderMap.set(folder, existing);
      }
    } catch (err) {
      console.warn(`[Media] Failed to list ${resourceType} resources:`, err);
    }
  }

  const folders: MediaFolderSummary[] = Array.from(folderMap.entries())
    .map(([name, folderItems]) => ({
      name,
      label: formatMediaFolderLabel(name),
      count: folderItems.length,
      totalBytes: folderItems.reduce((sum, item) => sum + item.bytes, 0),
      items: folderItems,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const totalBytes = items.reduce((sum, item) => sum + item.bytes, 0);
  return { configured: true, items, folders, totalBytes };
}

/**
 * Generates a signed upload payload that preserves the exact public_id inside
 * <CLOUDINARY_FOLDER>/<folder> so restored media keeps existing /media/... URLs working.
 */
export function createRestoreUploadSignature(params: {
  folder: string;
  publicId: string;
  resourceType: "image" | "raw" | "video";
  overwrite: boolean;
}) {
  const { cloudName, apiKey, apiSecret, baseFolder } = getCloudinaryConfig();
  if (!SAFE_FOLDER_PATTERN.test(params.folder)) {
    throw new Error("Invalid media folder name");
  }
  const cleanPublicId = params.publicId.replace(/^\/+|\/+$/g, "");
  if (!cleanPublicId || cleanPublicId.includes("..")) {
    throw new Error("Invalid media publicId");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const targetFolder = `${baseFolder}/${params.folder}`;
  const overwriteStr = params.overwrite ? "true" : "false";

  const signature = cloudinary.utils.api_sign_request(
    {
      timestamp,
      folder: targetFolder,
      public_id: cleanPublicId,
      overwrite: overwriteStr,
    },
    apiSecret
  );

  return {
    signature,
    timestamp,
    cloudName,
    apiKey,
    folder: targetFolder,
    publicId: cleanPublicId,
    resourceType: params.resourceType,
    overwrite: overwriteStr,
  };
}

export type CloudinaryAssetRef = {
  publicId: string;
  resourceType: "image" | "raw" | "video";
  explicitResourceType?: boolean;
};

/**
 * Builds the Cloudinary delivery URL for a clean /media/<folder>/<file> path.
 */
export function buildCloudinaryDeliveryUrl(
  folder: string,
  filePath: string,
  resourceType: "image" | "raw" | "video" = "image",
  preview = false
): string {
  const { cloudName, baseFolder } = getCloudinaryConfig();
  const cleanFile = filePath.replace(/^\/+/, "");
  if (preview && resourceType === "image" && /\.pdf$/i.test(cleanFile)) {
    const jpgFile = cleanFile.replace(/\.pdf$/i, ".jpg");
    return `https://res.cloudinary.com/${cloudName}/image/upload/pg_1,w_1200,q_auto,f_jpg/${baseFolder}/${folder}/${jpgFile}`;
  }
  return `https://res.cloudinary.com/${cloudName}/${resourceType}/upload/${baseFolder}/${folder}/${cleanFile}`;
}

/**
 * Extracts Cloudinary public_id and resource_type from either a res.cloudinary.com URL
 * or an app-relative/absolute /media/<folder>/<file> URL.
 * Returns null for unrelated external URLs.
 */
export function extractCloudinaryAsset(url: string): CloudinaryAssetRef | null {
  try {
    const parsed = url.startsWith("/") ? new URL(url, "http://localhost") : new URL(url);

    // Handle clean app URLs: /media/<folder>/<filename>[?rt=raw|video|image]
    const mediaMatch = parsed.pathname.match(/^\/media\/([^/]+)\/(.+)$/);
    if (mediaMatch) {
      const folder = mediaMatch[1];
      const filePart = decodeURIComponent(mediaMatch[2]);
      const baseFolder = (process.env.CLOUDINARY_FOLDER || "portfolio").replace(/^\/+|\/+$/g, "");
      const rtParam = parsed.searchParams.get("rt");
      const resourceType: "image" | "raw" | "video" =
        rtParam === "raw" || rtParam === "video" || rtParam === "image" ? rtParam : "image";

      const publicId =
        resourceType === "raw"
          ? `${baseFolder}/${folder}/${filePart}`
          : `${baseFolder}/${folder}/${filePart.replace(/\.[^./]+$/, "")}`;

      return {
        publicId,
        resourceType,
        explicitResourceType: rtParam !== null,
      };
    }

    if (parsed.hostname !== "res.cloudinary.com") {
      return null;
    }

    // Path format: /<cloud_name>/<resource_type>/upload/[transforms/][v<version>/]<public_id>[.ext]
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 4) return null;

    const configuredCloud = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    if (configuredCloud && parts[0] !== configuredCloud) {
      return null;
    }

    const resourceType = parts[1];
    if (resourceType !== "image" && resourceType !== "raw" && resourceType !== "video") {
      return null;
    }

    const uploadIdx = parts.indexOf("upload");
    if (uploadIdx === -1 || uploadIdx >= parts.length - 1) return null;

    let remainder = parts.slice(uploadIdx + 1);
    const versionIdx = remainder.findIndex((seg) => /^v\d+$/.test(seg));
    if (versionIdx !== -1) {
      remainder = remainder.slice(versionIdx + 1);
    }

    if (remainder.length === 0) return null;

    let publicId = decodeURIComponent(remainder.join("/"));
    if (resourceType !== "raw") {
      publicId = publicId.replace(/\.[^./]+$/, "");
    }

    return { publicId, resourceType, explicitResourceType: true };
  } catch {
    return null;
  }
}

/**
 * Deletes an asset from Cloudinary if the URL points to this app's Cloudinary account.
 * Failures are logged and do not throw so database cleanup is never blocked.
 */
export async function deleteFromCloudinaryByUrl(url: string | null | undefined) {
  if (!url) return { deleted: false, reason: "empty" as const };

  const asset = extractCloudinaryAsset(url);
  if (!asset) return { deleted: false, reason: "non-cloudinary" as const };

  try {
    getCloudinaryConfig();
    let res = await cloudinary.uploader.destroy(asset.publicId, {
      resource_type: asset.resourceType,
      invalidate: true,
    });

    if (res.result === "not found" && !asset.explicitResourceType && asset.resourceType === "image") {
      const parsed = url.startsWith("/") ? new URL(url, "http://localhost") : new URL(url);
      const rawMatch = parsed.pathname.match(/^\/media\/([^/]+)\/(.+)$/);
      if (rawMatch) {
        const baseFolder = (process.env.CLOUDINARY_FOLDER || "portfolio").replace(/^\/+|\/+$/g, "");
        const rawPublicId = `${baseFolder}/${rawMatch[1]}/${decodeURIComponent(rawMatch[2])}`;
        res = await cloudinary.uploader.destroy(rawPublicId, {
          resource_type: "raw",
          invalidate: true,
        });
      }
    }

    console.log(`[Cloudinary] Destroyed ${asset.resourceType}:${asset.publicId} -> ${res.result}`);
    return { deleted: res.result === "ok", result: res.result as string };
  } catch (err) {
    console.error(`[Cloudinary] Failed to delete ${asset.publicId}:`, err);
    return { deleted: false, reason: "error" as const };
  }
}

/**
 * Uploads a raw Buffer (e.g. an inbound email attachment) to Cloudinary and returns
 * a clean domain-relative /media/<folder>/<filename> URL.
 */
export async function uploadBufferToCloudinary(params: {
  folder: MediaFolder;
  filename: string;
  buffer: Buffer;
  contentType?: string;
}): Promise<{ url: string; resourceType: "image" | "raw"; bytes: number } | null> {
  if (
    !process.env.CLOUDINARY_CLOUD_NAME?.trim() ||
    !process.env.CLOUDINARY_API_KEY?.trim() ||
    !process.env.CLOUDINARY_API_SECRET?.trim()
  ) {
    return null;
  }

  const { baseFolder } = getCloudinaryConfig();
  const isImage = Boolean(params.contentType?.toLowerCase().startsWith("image/"));
  const resourceType: "image" | "raw" = isImage ? "image" : "raw";
  const safeBase = params.filename
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "attachment";
  const uniqueName = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}_${safeBase}`;
  const publicId = isImage ? uniqueName.replace(/\.[^./]+$/, "") : uniqueName;
  const targetFolder = `${baseFolder}/${params.folder}`;

  return new Promise((resolve) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: targetFolder,
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
      },
      (err, result) => {
        if (err || !result) {
          console.warn("[Cloudinary] Buffer upload failed:", err?.message || "unknown error");
          resolve(null);
          return;
        }
        const prefix = `${targetFolder}/`;
        const relative = result.public_id.startsWith(prefix)
          ? result.public_id.slice(prefix.length)
          : result.public_id.split("/").pop() || uniqueName;
        const ext = result.format ? `.${result.format}` : "";
        const finalName =
          resourceType === "raw"
            ? relative
            : ext && !relative.toLowerCase().endsWith(ext.toLowerCase())
              ? `${relative}${ext}`
              : relative;
        const encoded = finalName.split("/").map(encodeURIComponent).join("/");
        const rtQuery = resourceType === "raw" ? "?rt=raw" : "";
        resolve({
          url: `/media/${params.folder}/${encoded}${rtQuery}`,
          resourceType,
          bytes: Number(result.bytes ?? params.buffer.length),
        });
      }
    );
    stream.end(params.buffer);
  });
}

/**
 * Resolves an internal /media/<folder>/<filename> URL to its direct Cloudinary HTTPS URL
 * so server-side mailers (nodemailer) can fetch and attach the file.
 */
export function resolveMediaDownloadUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const asset = extractCloudinaryAsset(url);
  if (!asset) return url;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (!cloudName) return url;
  const parsed = new URL(url, "http://localhost");
  const mediaMatch = parsed.pathname.match(/^\/media\/([^/]+)\/(.+)$/);
  const extMatch = mediaMatch ? decodeURIComponent(mediaMatch[2]).match(/(\.[a-z0-9]+)$/i) : null;
  const suffix = asset.resourceType === "raw" ? "" : extMatch ? extMatch[1] : "";
  return `https://res.cloudinary.com/${cloudName}/${asset.resourceType}/upload/${asset.publicId}${suffix}`;
}
