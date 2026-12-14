import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useTheme } from "@/contexts/ThemeContext";
import { readBootProfileCache, writeBootProfileCache } from "@/lib/bootProfileCache";
import { trpc } from "@/lib/trpc";

const FALLBACK_NAME = "Dilum Tharinda";
const FALLBACK_TITLE = "DevOps, Full-Stack & IoT Portfolio";
const FALLBACK_DESCRIPTION =
  "Portfolio featuring DevOps & Cloud automation, IoT & Embedded systems, Full-Stack software engineering, certifications, and articles.";

function setMetaContent(name: string, content: string, attribute: "name" | "property" = "name") {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, name);
    document.head.append(meta);
  }
  meta.content = content;
}

function getTabTitle(path: string, name: string, title: string, bio: string) {
  if (path === "/login") return `Sign In · ${name}`;
  if (path === "/admin" || path.startsWith("/admin/")) return `Admin · ${name}`;
  if (path !== "/") return `Page Not Found · ${name}`;

  const snippet = bio.length > 80 ? `${bio.slice(0, 77).trimEnd()}...` : bio;
  return `${name} — ${title} · ${snippet}`;
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function useDynamicFavicon() {
  const { theme } = useTheme();
  const [location] = useLocation();
  const { data: profile } = trpc.portfolio.getProfile.useQuery();
  const [cachedProfile] = useState(readBootProfileCache);

  const name = profile?.name?.trim() || cachedProfile?.name?.trim() || FALLBACK_NAME;
  const title = profile?.title?.trim() || cachedProfile?.title?.trim() || FALLBACK_TITLE;
  const bio = profile?.bio?.trim() || cachedProfile?.bio?.trim() || FALLBACK_DESCRIPTION;
  const letter = Array.from(name)[0]?.toLocaleUpperCase() || "D";

  useEffect(() => {
    if (profile) writeBootProfileCache(profile);
  }, [profile]);

  useEffect(() => {
    const tabTitle = getTabTitle(location, name, title, bio);
    const description = `${name} — ${title}. ${bio}`.replace(/\s+/g, " ").slice(0, 160);
    document.title = tabTitle;
    setMetaContent("description", description);
    setMetaContent("og:title", tabTitle, "property");
    setMetaContent("og:description", description, "property");
    setMetaContent("twitter:title", tabTitle);
    setMetaContent("twitter:description", description);
  }, [bio, location, name, title]);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is unavailable; dynamic favicon cannot be rendered.");
    }

    let icon = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.append(icon);
    }

    const background = theme === "dark" ? "#09090b" : "#ffffff";
    const foreground = theme === "dark" ? "#ffffff" : "#09090b";
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let intervalId: number | undefined;
    let phase = 0;

    const render = (animate: boolean) => {
      context.clearRect(0, 0, canvas.width, canvas.height);

      drawRoundedRect(context, 2, 2, 60, 60, 14);
      context.fillStyle = background;
      context.fill();
      context.strokeStyle = theme === "dark" ? "#27272a" : "#d4d4d8";
      context.lineWidth = 1;
      context.stroke();

      if (animate) {
        context.beginPath();
        context.arc(32, 32, 27, phase, phase + Math.PI * 1.35);
        context.strokeStyle = "#10b981";
        context.lineWidth = 2.5;
        context.lineCap = "round";
        context.stroke();
      }

      context.fillStyle = foreground;
      context.font = "700 40px Arial, Helvetica, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(letter, 32, 34);

      context.beginPath();
      context.arc(51, 13, 3.5, 0, Math.PI * 2);
      context.fillStyle = "#10b981";
      context.fill();

      icon!.type = "image/png";
      icon!.sizes.value = "64x64";
      icon!.href = canvas.toDataURL("image/png");
    };

    const stopAnimation = () => {
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
        intervalId = undefined;
      }
    };
    const syncAnimation = () => {
      stopAnimation();
      const animate = !document.hidden && !motionPreference.matches;
      render(false);
      if (animate) {
        intervalId = window.setInterval(() => {
          phase += Math.PI / 8;
          render(true);
        }, 250);
      }
    };
    const handleMotionChange = () => syncAnimation();

    syncAnimation();
    document.addEventListener("visibilitychange", syncAnimation);
    motionPreference.addEventListener("change", handleMotionChange);

    return () => {
      stopAnimation();
      document.removeEventListener("visibilitychange", syncAnimation);
      motionPreference.removeEventListener("change", handleMotionChange);
    };
  }, [letter, theme]);
}

export default useDynamicFavicon;
