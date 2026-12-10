"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Camera, CameraOff, Copy, ImageUp, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PersonAvatar } from "@/components/social/person-avatar";
import { useSession } from "@/components/session-provider";
import { friendLink, parseFriendCode } from "@/lib/friend-code";

/* -------------------------------------------------------------------------- */
/* My QR code                                                                  */
/* -------------------------------------------------------------------------- */

export function MyQrDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { profile } = useSession();
  const [src, setSrc] = React.useState<string | null>(null);
  const link = typeof window === "undefined" ? "" : friendLink(profile.username, window.location.origin);

  React.useEffect(() => {
    if (!open || !link) return;
    let cancelled = false;
    // High error correction so the PIPO badge in the middle doesn't stop it from scanning.
    QRCode.toString(link, { type: "svg", errorCorrectionLevel: "H", margin: 1, color: { dark: "#0b1220ff", light: "#ffffffff" } })
      .then((svg) => !cancelled && setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => !cancelled && setSrc(null));
    return () => {
      cancelled = true;
    };
  }, [open, link]);

  async function share() {
    try {
      await navigator.share({ title: "Add me on PIPO", text: `Add me as a friend on PIPO: @${profile.username}`, url: link });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") copy();
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast.message(link);
    }
  }
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>My QR code</DialogTitle>
          <DialogDescription>Friends scan this to add you. It works with PIPO&apos;s scanner or any phone camera.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 pb-2">
          <div className="relative w-full max-w-[280px] rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            {src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={`QR code to add @${profile.username} on PIPO`} className="aspect-square w-full" data-testid="my-qr" />
            ) : (
              <Skeleton className="aspect-square w-full rounded-xl" />
            )}
            {src && (
              <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl bg-white p-1 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/icon-192.png" alt="" className="h-full w-full rounded-xl" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <PersonAvatar person={profile} className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{profile.full_name || `@${profile.username}`}</p>
              <p className="truncate text-sm text-muted-foreground">@{profile.username}</p>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            {canShare ? (
              <Button onClick={share}>
                <Share2 /> Share
              </Button>
            ) : (
              <Button onClick={copy}>
                <Copy /> Copy link
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Scanner                                                                     */
/* -------------------------------------------------------------------------- */

type Decoder = (src: HTMLVideoElement | ImageBitmap | HTMLImageElement, thorough?: boolean) => Promise<string | null>;

interface BarcodeDetectorLike {
  detect(src: CanvasImageSource | ImageBitmapSource): Promise<{ rawValue: string }[]>;
}
interface BarcodeDetectorCtor {
  new (opts: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

/** The phone's built-in QR reader when it has one (Chrome on Android), otherwise jsQR. */
async function makeDecoder(): Promise<Decoder> {
  const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (BD) {
    try {
      const formats = (await BD.getSupportedFormats?.()) ?? ["qr_code"];
      if (formats.includes("qr_code")) {
        const detector = new BD({ formats: ["qr_code"] });
        const fallback = await jsQrDecoder();
        return async (src, thorough) => {
          try {
            const found = await detector.detect(src);
            if (found[0]?.rawValue) return found[0].rawValue;
          } catch {
            /* fall through */
          }
          return thorough ? fallback(src, true) : null;
        };
      }
    } catch {
      /* use jsQR */
    }
  }
  return jsQrDecoder();
}

async function jsQrDecoder(): Promise<Decoder> {
  const jsQR = (await import("jsqr")).default;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (src, thorough) => {
    if (!ctx) return null;
    const w = "videoWidth" in src ? src.videoWidth : src.width;
    const h = "videoHeight" in src ? src.videoHeight : src.height;
    if (!w || !h) return null;
    const scale = Math.min(1, (thorough ? 1200 : 720) / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: thorough ? "attemptBoth" : "dontInvert" })?.data ?? null;
  };
}

type CamState = "starting" | "scanning" | "denied" | "unavailable";

export function ScanQrDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [cam, setCam] = React.useState<CamState>("starting");
  const [error, setError] = React.useState<string | null>(null);
  const [reading, setReading] = React.useState(false);

  const found = React.useCallback(
    (text: string) => {
      const username = parseFriendCode(text);
      if (!username) {
        setError("That QR code isn't a PIPO friend code.");
        return false;
      }
      onOpenChange(false);
      router.push(`/friends/add/${username}`);
      return true;
    },
    [onOpenChange, router],
  );

  React.useEffect(() => {
    if (!open) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    setError(null);
    setCam("starting");

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCam("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch (e) {
        setCam((e as Error)?.name === "NotAllowedError" ? "denied" : "unavailable");
        return;
      }
      const video = videoRef.current;
      if (stopped || !video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => {});
      setCam("scanning");
      const decode = await makeDecoder();
      let last = 0;
      let busy = false;
      const tick = async (t: number) => {
        if (stopped) return;
        if (!busy && t - last > 180 && video.readyState >= 2) {
          last = t;
          busy = true;
          const text = await decode(video);
          busy = false;
          if (stopped) return;
          if (text && found(text)) return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, found]);

  async function fromPhoto(file: File) {
    setReading(true);
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const text = await (await makeDecoder())(bitmap, true);
      bitmap.close();
      if (!text) setError("No QR code found in that photo. Try a clearer one.");
      else found(text);
    } catch {
      setError("Couldn't open that photo.");
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan a friend&apos;s QR code</DialogTitle>
          <DialogDescription>Point your camera at the code on their PIPO Friends page.</DialogDescription>
        </DialogHeader>
        <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl bg-black">
          <video ref={videoRef} className="h-full w-full object-cover" playsInline muted autoPlay aria-label="Camera preview" />
          {cam === "scanning" && (
            <div className="pointer-events-none absolute inset-[14%] rounded-2xl border-[3px] border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          )}
          {cam !== "scanning" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/90">
              {cam === "starting" ? (
                <span className="flex flex-col items-center gap-2">
                  <Camera className="h-7 w-7 animate-pulse" /> Starting camera…
                </span>
              ) : (
                <span className="flex flex-col items-center gap-2">
                  <CameraOff className="h-7 w-7" />
                  {cam === "denied" ? "Camera access is off. Allow it in your browser settings, or scan from a photo." : "No camera available here. Scan from a photo instead."}
                </span>
              )}
            </div>
          )}
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} data-testid="qr-photo-input" />
        <Button variant="outline" loading={reading} onClick={() => fileRef.current?.click()}>
          <ImageUp /> Scan from a photo
        </Button>
      </DialogContent>
    </Dialog>
  );
}
