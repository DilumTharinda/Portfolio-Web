import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useTheme } from "@/contexts/ThemeContext";

interface Keyframe {
  t: number;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

const DESKTOP_KEYFRAMES: Keyframe[] = [
  { t: 0.0, x: 2.35, y: 0.2, z: 0.85, rotX: 1.38, rotY: -0.22, rotZ: -0.06 },
  { t: 0.2, x: -2.45, y: 0.1, z: -0.2, rotX: 1.05, rotY: 0.55, rotZ: -0.18 },
  { t: 0.4, x: 2.55, y: -0.15, z: 0.25, rotX: 0.75, rotY: -1.15, rotZ: 0.24 },
  { t: 0.6, x: -2.15, y: 0.2, z: -0.55, rotX: 1.15, rotY: 1.35, rotZ: -0.15 },
  { t: 0.8, x: 2.25, y: -0.05, z: -0.15, rotX: 0.9, rotY: 2.45, rotZ: 0.2 },
  { t: 1.0, x: -2.1, y: -0.25, z: 0.05, rotX: 1.28, rotY: 3.14, rotZ: -0.1 },
];

const MOBILE_KEYFRAMES: Keyframe[] = [
  { t: 0.0, x: 0, y: 0.25, z: -1.15, rotX: 1.38, rotY: 0, rotZ: 0 },
  { t: 0.25, x: -0.9, y: 0.15, z: -1.55, rotX: 1.05, rotY: 0.65, rotZ: -0.14 },
  { t: 0.5, x: 0.9, y: -0.2, z: -1.5, rotX: 0.8, rotY: -1.15, rotZ: 0.18 },
  { t: 0.75, x: -0.85, y: 0.1, z: -1.65, rotX: 1.1, rotY: 1.75, rotZ: -0.12 },
  { t: 1.0, x: 0.75, y: -0.2, z: -1.5, rotX: 1.2, rotY: 2.9, rotZ: 0.1 },
];

function sampleKeyframes(frames: Keyframe[], progress: number): Keyframe {
  const clamped = Math.max(0, Math.min(1, progress));
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const span = b.t - a.t || 1;
      const local = (clamped - a.t) / span;
      // Smoothstep easing between scroll waypoints
      const e = local * local * (3 - 2 * local);
      return {
        t: clamped,
        x: THREE.MathUtils.lerp(a.x, b.x, e),
        y: THREE.MathUtils.lerp(a.y, b.y, e),
        z: THREE.MathUtils.lerp(a.z, b.z, e),
        rotX: THREE.MathUtils.lerp(a.rotX, b.rotX, e),
        rotY: THREE.MathUtils.lerp(a.rotY, b.rotY, e),
        rotZ: THREE.MathUtils.lerp(a.rotZ, b.rotZ, e),
      };
    }
  }
  return frames[frames.length - 1];
}

function createShieldTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Brushed metallic base
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, "#cfd8dc");
    grad.addColorStop(0.5, "#9aa7b2");
    grad.addColorStop(1, "#7b8a96");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle brushed metal grain
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Laser-etched border
    ctx.strokeStyle = "rgba(20, 30, 38, 0.45)";
    ctx.lineWidth = 8;
    ctx.strokeRect(26, 26, 460, 460);

    // Pin-1 alignment dot
    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.arc(68, 68, 12, 0, Math.PI * 2);
    ctx.fill();

    // Laser-etched MCU typography
    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 52px monospace";
    ctx.textAlign = "center";
    ctx.fillText("ESP32-S3", 256, 215);

    ctx.font = "600 26px monospace";
    ctx.fillStyle = "#334155";
    ctx.fillText("WROOM-1 · DUAL 240MHz", 256, 268);

    ctx.font = "500 22px monospace";
    ctx.fillStyle = "#475569";
    ctx.fillText("Wi-Fi 6 · BLE 5.0 · EDGE", 256, 320);

    // Subtle Wi-Fi wave emblem
    ctx.strokeStyle = "#059669";
    ctx.lineWidth = 5;
    for (let r = 18; r <= 42; r += 12) {
      ctx.beginPath();
      ctx.arc(256, 412, r, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.fillStyle = "#059669";
    ctx.beginPath();
    ctx.arc(256, 414, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function buildMicrocontrollerBoard() {
  const boardGroup = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Main PCB Substrate
  const pcbGeo = track(new THREE.BoxGeometry(2.2, 0.12, 3.6));
  const pcbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b2a22,
      roughness: 0.42,
      metalness: 0.22,
    })
  );
  const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
  boardGroup.add(pcbMesh);

  // Subtle gold silkscreen border frame
  const pcbEdges = track(new THREE.EdgesGeometry(pcbGeo));
  const edgeMat = track(
    new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
    })
  );
  boardGroup.add(new THREE.LineSegments(pcbEdges, edgeMat));

  // 2. PCB Antenna Meander Zone (Top of Board)
  const antennaZoneGeo = track(new THREE.BoxGeometry(1.45, 0.02, 0.48));
  const antennaZoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x081c17,
      roughness: 0.6,
      metalness: 0.1,
    })
  );
  const antennaZone = new THREE.Mesh(antennaZoneGeo, antennaZoneMat);
  antennaZone.position.set(0, 0.07, -1.48);
  boardGroup.add(antennaZone);

  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.28,
      metalness: 0.88,
    })
  );

  // Gold antenna traces
  const traceHorizGeo = track(new THREE.BoxGeometry(0.18, 0.015, 0.05));
  const traceVertGeo = track(new THREE.BoxGeometry(0.05, 0.015, 0.34));
  for (let i = 0; i < 6; i++) {
    const xPos = -0.52 + i * 0.21;
    const vTrace = new THREE.Mesh(traceVertGeo, goldMat);
    vTrace.position.set(xPos, 0.085, -1.48);
    boardGroup.add(vTrace);

    if (i < 5) {
      const hTrace = new THREE.Mesh(traceHorizGeo, goldMat);
      hTrace.position.set(xPos + 0.105, 0.085, i % 2 === 0 ? -1.63 : -1.33);
      boardGroup.add(hTrace);
    }
  }

  // 3. Brushed Metallic RF / MCU Shield
  const shieldTex = track(createShieldTexture());
  const shieldSideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.85,
    })
  );
  const shieldTopMat = track(
    new THREE.MeshStandardMaterial({
      map: shieldTex,
      roughness: 0.3,
      metalness: 0.72,
    })
  );
  const shieldGeo = track(new THREE.BoxGeometry(1.38, 0.22, 1.42));
  const shieldMesh = new THREE.Mesh(shieldGeo, [
    shieldSideMat,
    shieldSideMat,
    shieldTopMat,
    shieldSideMat,
    shieldSideMat,
    shieldSideMat,
  ]);
  shieldMesh.position.set(0, 0.17, -0.46);
  boardGroup.add(shieldMesh);

  // 4. Secondary USB-UART Bridge IC & Voltage Regulator
  const chipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161b22,
      roughness: 0.45,
      metalness: 0.25,
    })
  );
  const uartChipGeo = track(new THREE.BoxGeometry(0.46, 0.09, 0.46));
  const uartChip = new THREE.Mesh(uartChipGeo, chipMat);
  uartChip.position.set(-0.28, 0.105, 0.78);
  boardGroup.add(uartChip);

  const vregGeo = track(new THREE.BoxGeometry(0.32, 0.1, 0.22));
  const vreg = new THREE.Mesh(vregGeo, chipMat);
  vreg.position.set(0.42, 0.11, 0.62);
  boardGroup.add(vreg);

  // Copper routing lines between MCU and UART/GPIO
  const routeGeoLong = track(new THREE.BoxGeometry(0.03, 0.01, 0.75));
  for (let i = 0; i < 5; i++) {
    const route = new THREE.Mesh(routeGeoLong, goldMat);
    route.position.set(-0.42 + i * 0.14, 0.066, 0.42);
    boardGroup.add(route);
  }

  // 5. Dual GPIO Header Strips (15 pins per side)
  const headerHousingGeo = track(new THREE.BoxGeometry(0.18, 0.14, 3.05));
  const headerHousingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.65,
      metalness: 0.15,
    })
  );
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(headerHousingGeo, headerHousingMat);
    housing.position.set(side * 0.96, 0.13, 0.04);
    boardGroup.add(housing);
  }

  const pinGeo = track(new THREE.BoxGeometry(0.045, 0.42, 0.045));
  const pinCount = 15;
  for (let i = 0; i < pinCount; i++) {
    const zPos = -1.36 + (i * 2.8) / (pinCount - 1);
    for (const side of [-1, 1]) {
      const pin = new THREE.Mesh(pinGeo, goldMat);
      pin.position.set(side * 0.96, 0.02, zPos);
      boardGroup.add(pin);
    }
  }

  // 6. USB-C Port (Bottom Edge)
  const usbShellGeo = track(new THREE.BoxGeometry(0.68, 0.22, 0.44));
  const usbShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const usbShell = new THREE.Mesh(usbShellGeo, usbShellMat);
  usbShell.position.set(0, 0.16, 1.66);
  boardGroup.add(usbShell);

  const usbInnerGeo = track(new THREE.BoxGeometry(0.52, 0.11, 0.08));
  const usbInner = new THREE.Mesh(usbInnerGeo, headerHousingMat);
  usbInner.position.set(0, 0.16, 1.86);
  boardGroup.add(usbInner);

  // 7. Tactile BOOT & EN Micro-Buttons
  const btnBaseGeo = track(new THREE.BoxGeometry(0.22, 0.08, 0.16));
  const btnCapGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 16));
  for (const side of [-1, 1]) {
    const base = new THREE.Mesh(btnBaseGeo, usbShellMat);
    base.position.set(side * 0.56, 0.1, 1.38);
    boardGroup.add(base);

    const cap = new THREE.Mesh(btnCapGeo, headerHousingMat);
    cap.position.set(side * 0.56, 0.16, 1.38);
    boardGroup.add(cap);
  }

  // 8. Pulsing Status LEDs (Emerald TX + Amber RX)
  const ledGeo = track(new THREE.BoxGeometry(0.11, 0.06, 0.07));
  const txLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  const txLed = new THREE.Mesh(ledGeo, txLedMat);
  txLed.position.set(0.42, 0.095, 1.04);
  boardGroup.add(txLed);

  const rxLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const rxLed = new THREE.Mesh(ledGeo, rxLedMat);
  rxLed.position.set(0.22, 0.095, 1.04);
  boardGroup.add(rxLed);

  // Subtle emerald point light attached to TX LED
  const ledLight = new THREE.PointLight(0x10b981, 1.4, 4.5);
  ledLight.position.set(0.42, 0.35, 1.04);
  boardGroup.add(ledLight);

  return { boardGroup, txLedMat, rxLedMat, ledLight, pcbMat, disposables };
}

export function IoTMicrocontroller3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTheme();
  const isDarkRef = useRef(theme === "dark");

  useEffect(() => {
    isDarkRef.current = theme === "dark";
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    const prefersReducedMotion = Boolean(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // Gracefully skip if WebGL context is unavailable
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 0.3, 7.2);

    const updateSize = () => {
      const w = window.innerWidth;
      const h = Math.max(window.innerHeight, 1);
      const maxDpr = w < 768 ? 1.25 : 1.75;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, isDarkRef.current ? 0.7 : 1.15);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xe2f8f0, 1.85);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.35);
    rimLight.position.set(-6, -3, 4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    fillLight.position.set(0, 5, -6);
    scene.add(fillLight);

    // Build Procedural Microcontroller
    const { boardGroup, txLedMat, rxLedMat, ledLight, pcbMat, disposables } =
      buildMicrocontrollerBoard();
    scene.add(boardGroup);

    // Smooth state for scroll & pointer interpolation (start facing front upright)
    const current = { x: 2.2, y: 0.15, z: 0.85, rotX: 1.38, rotY: -0.18, rotZ: -0.04 };
    const pointer = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (window.innerWidth < 768) return;
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    let rafId = 0;
    let isHidden = document.hidden;
    const clock = new THREE.Clock();

    const getScrollProgress = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    const getHeroStageWorldPos = (isMobile: boolean) => {
      if (isMobile) {
        // On mobile, place 3D ESP32 cleanly behind the profile picture & description
        return { x: 0, y: 0.25, z: -1.15 };
      }
      const stage = document.querySelector<HTMLElement>('[data-iot-hero-stage="true"]');
      if (!stage) {
        return { x: 2.2, y: 0.15, z: 0.85 };
      }
      const rect = stage.getBoundingClientRect();
      const ndcX = ((rect.left + rect.width / 2) / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ndcY = -((rect.top + rect.height / 2) / Math.max(window.innerHeight, 1)) * 2 + 1;

      const targetZ = 0.85;
      const dist = camera.position.z - targetZ;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
      const halfW = halfH * camera.aspect;

      return {
        x: ndcX * halfW,
        y: camera.position.y + ndcY * halfH,
        z: targetZ,
      };
    };

    let currentOpacity = window.innerWidth < 1024 ? (isDarkRef.current ? 0.36 : 0.26) : 1;
    let currentScale = window.innerWidth < 1024 ? 0.82 : 1.18;

    const renderFrame = () => {
      if (isHidden) return;
      rafId = window.requestAnimationFrame(renderFrame);

      const elapsed = clock.getElapsedTime();
      const isMobile = window.innerWidth < 1024;
      const frames = isMobile ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES;
      const bgTarget = sampleKeyframes(frames, getScrollProgress());

      // Smoothly transition from 100% clear Hero showcase (top) -> ambient background as user scrolls down
      const heroTransitionPx = isMobile ? 360 : 460;
      const rawBlend = Math.max(0, Math.min(1, window.scrollY / heroTransitionPx));
      const bgBlend = rawBlend * rawBlend * (3 - 2 * rawBlend);

      const heroPos = getHeroStageWorldPos(isMobile);
      const targetX = THREE.MathUtils.lerp(heroPos.x, bgTarget.x, bgBlend);
      const targetY = THREE.MathUtils.lerp(heroPos.y, bgTarget.y, bgBlend);
      const targetZ = THREE.MathUtils.lerp(heroPos.z, bgTarget.z, bgBlend);

      const heroRotX = 1.38;
      const heroRotY = isMobile ? 0 : -0.18;
      const heroRotZ = isMobile ? 0 : -0.04;
      const targetRotX = THREE.MathUtils.lerp(heroRotX, bgTarget.rotX, bgBlend);
      const targetRotY = THREE.MathUtils.lerp(heroRotY, bgTarget.rotY, bgBlend);
      const targetRotZ = THREE.MathUtils.lerp(heroRotZ, bgTarget.rotZ, bgBlend);

      // Adaptive dark/light lighting
      ambientLight.intensity = isDarkRef.current ? 0.85 : 1.25;
      pcbMat.color.setHex(isDarkRef.current ? 0x0b2a22 : 0x0f3b2e);

      const lerpFactor = prefersReducedMotion ? 1 : 0.075;
      current.x = THREE.MathUtils.lerp(current.x, targetX, lerpFactor);
      current.y = THREE.MathUtils.lerp(current.y, targetY, lerpFactor);
      current.z = THREE.MathUtils.lerp(current.z, targetZ, lerpFactor);
      current.rotX = THREE.MathUtils.lerp(current.rotX, targetRotX, lerpFactor);
      current.rotY = THREE.MathUtils.lerp(current.rotY, targetRotY, lerpFactor);
      current.rotZ = THREE.MathUtils.lerp(current.rotZ, targetRotZ, lerpFactor);

      const targetScale = THREE.MathUtils.lerp(
        isMobile ? 0.82 : 1.18,
        isMobile ? 0.68 : 0.88,
        bgBlend
      );
      currentScale = THREE.MathUtils.lerp(currentScale, targetScale, lerpFactor);

      const bgOpacity = isDarkRef.current ? 0.52 : 0.38;
      const heroOpacity = isMobile ? (isDarkRef.current ? 0.36 : 0.26) : 1;
      const targetOpacity = THREE.MathUtils.lerp(heroOpacity, bgOpacity, bgBlend);
      currentOpacity = THREE.MathUtils.lerp(currentOpacity, targetOpacity, lerpFactor);
      container.style.opacity = currentOpacity.toFixed(3);

      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.1;
      // Gentle front-facing sway in Hero -> full continuous 3D spin once scrolled into background
      const heroSwayZ = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.75) * 0.16;
      const bgSpinY = prefersReducedMotion ? 0 : elapsed * 0.3;
      const dynamicRotZ = THREE.MathUtils.lerp(heroSwayZ, 0, bgBlend);
      const dynamicRotY = THREE.MathUtils.lerp(0, bgSpinY, bgBlend);

      const pointerTiltX = prefersReducedMotion ? 0 : pointer.y * 0.14;
      const pointerTiltY = prefersReducedMotion ? 0 : pointer.x * 0.2;

      boardGroup.position.set(current.x, current.y + floatY, current.z);
      boardGroup.rotation.set(
        current.rotX + pointerTiltX,
        current.rotY + dynamicRotY + pointerTiltY,
        current.rotZ + dynamicRotZ
      );
      boardGroup.scale.setScalar(currentScale);

      // Pulsing telemetry LEDs
      if (!prefersReducedMotion) {
        const txPulse = 1.1 + Math.abs(Math.sin(elapsed * 3.2)) * 2.0;
        const rxPulse = 0.6 + Math.abs(Math.sin(elapsed * 5.4 + 1.1)) * 1.6;
        txLedMat.emissiveIntensity = txPulse;
        rxLedMat.emissiveIntensity = rxPulse;
        ledLight.intensity = 0.9 + Math.abs(Math.sin(elapsed * 3.2)) * 1.1;
      }

      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      isHidden = document.hidden;
      if (!isHidden) {
        clock.getDelta();
        rafId = window.requestAnimationFrame(renderFrame);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener("resize", updateSize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (prefersReducedMotion) {
      // Render once on load and on scroll for reduced-motion users
      const renderReduced = () => {
        const isMobile = window.innerWidth < 1024;
        const target = sampleKeyframes(
          isMobile ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES,
          getScrollProgress()
        );
        boardGroup.position.set(target.x, target.y, target.z);
        boardGroup.rotation.set(target.rotX, target.rotY, target.rotZ);
        boardGroup.scale.setScalar(isMobile ? 0.72 : 0.92);
        renderer.render(scene, camera);
      };
      renderReduced();
      window.addEventListener("scroll", renderReduced, { passive: true });
      return () => {
        window.removeEventListener("scroll", renderReduced);
        window.removeEventListener("resize", updateSize);
        window.removeEventListener("pointermove", handlePointerMove);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        disposables.forEach(d => d.dispose());
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateSize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      disposables.forEach(d => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
