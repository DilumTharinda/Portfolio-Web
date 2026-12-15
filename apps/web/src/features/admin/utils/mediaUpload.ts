import type { MediaFolder } from "../components/MediaUploadInput";

export type CloudinaryUploadSignature = {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
};

export type UploadedMediaFile = {
  name: string;
  url: string;
  contentType?: string;
  size: number;
  resourceType: "image" | "raw";
};

/**
 * Uploads a File directly from the browser to Cloudinary using a server-issued signature
 * and returns the clean domain-relative /media/<folder>/<filename> URL.
 */
export async function uploadSignedCloudinaryFile(params: {
  file: File;
  folder: MediaFolder;
  signature: CloudinaryUploadSignature;
}): Promise<UploadedMediaFile> {
  const { file, folder, signature } = params;
  const maxBytes = 25 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("File is too large (max 25 MB).");
  }
  const isImage = file.type.startsWith("image/");
  const resourceType: "image" | "raw" = isImage ? "image" : "raw";

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("folder", signature.folder);

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 45_000);
  let res: Response;
  try {
    res = await fetch(
      `https://api.cloudinary.com/v1_1/${signature.cloudName}/${resourceType}/upload`,
      { method: "POST", body: formData, signal: controller.signal }
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  if (!res.ok) {
    throw new Error(`Failed to upload ${file.name}`);
  }

  const data = (await res.json()) as {
    public_id?: string;
    format?: string;
    bytes?: number;
  };

  const prefix = `${signature.folder}/`;
  const relativeId = data.public_id?.startsWith(prefix)
    ? data.public_id.slice(prefix.length)
    : data.public_id?.split("/").pop() || file.name;
  const ext = data.format ? `.${data.format}` : "";
  const filename =
    resourceType === "raw"
      ? relativeId
      : ext && !relativeId.toLowerCase().endsWith(ext.toLowerCase())
        ? `${relativeId}${ext}`
        : relativeId;

  const rtQuery = resourceType === "raw" ? "?rt=raw" : "";
  const encodedPath = filename.split("/").map(encodeURIComponent).join("/");

  return {
    name: file.name,
    url: `/media/${folder}/${encodedPath}${rtQuery}`,
    contentType: file.type || undefined,
    size: data.bytes ?? file.size,
    resourceType,
  };
}
