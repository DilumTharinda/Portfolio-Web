import { v2 as cloudinary } from "cloudinary";

export const MEDIA_FOLDERS = ["profile", "cv", "projects", "certificates", "blog"] as const;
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

export type CloudinaryAssetRef = {
  publicId: string;
  resourceType: "image" | "raw" | "video";
  explicitResourceType?: boolean;
};

/**
 * Builds the Cloudinary delivery URL for a clean /media/<folder>/<file> path.
 */
export function buildCloudinaryDeliveryUrl(
  folder: MediaFolder,
  filePath: string,
  resourceType: "image" | "raw" | "video" = "image"
): string {
  const { cloudName, baseFolder } = getCloudinaryConfig();
  const cleanFile = filePath.replace(/^\/+/, "");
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
