import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";

export const AvatarCropDialog = ({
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
