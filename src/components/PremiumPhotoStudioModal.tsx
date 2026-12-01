import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  ImagePlus,
  Sparkles,
  SwitchCamera,
  RotateCcw,
  RotateCw,
  Check,
  X,
  SlidersHorizontal,
  ShieldCheck,
  Loader2,
  Eye,
} from 'lucide-react';

export interface PhotoFilterPreset {
  id: string;
  label: string;
  shortDesc: string;
  swatchGradient: string;
  cssBase: string;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia?: number;
  grayscale?: boolean;
  coolShift?: boolean;
}

export const PHOTO_FILTERS: PhotoFilterPreset[] = [
  {
    id: 'original',
    label: 'ต้นฉบับ',
    shortDesc: 'สีจริงมาตรฐาน',
    swatchGradient: 'linear-gradient(135deg, #64748b 0%, #94a3b8 100%)',
    cssBase: '',
    brightness: 1,
    contrast: 1,
    saturate: 1,
  },
  {
    id: 'hospital_pro',
    label: 'Clinical Pro',
    shortDesc: 'สว่างคมชัดระดับคลินิก',
    swatchGradient: 'linear-gradient(135deg, #0ea5e9 0%, #10b981 100%)',
    cssBase: 'brightness(1.07) contrast(1.12) saturate(1.12)',
    brightness: 1.07,
    contrast: 1.12,
    saturate: 1.12,
  },
  {
    id: 'vivid',
    label: 'Vivid HDR',
    shortDesc: 'สีสดคมชัดลึก',
    swatchGradient: 'linear-gradient(135deg, #ec4899 0%, #f59e0b 100%)',
    cssBase: 'brightness(1.03) contrast(1.16) saturate(1.38)',
    brightness: 1.03,
    contrast: 1.16,
    saturate: 1.38,
  },
  {
    id: 'luxury_gold',
    label: 'Luxury Gold',
    shortDesc: 'โทนอุ่นหรูพรีเมียม',
    swatchGradient: 'linear-gradient(135deg, #d97706 0%, #fde047 100%)',
    cssBase: 'brightness(1.04) contrast(1.08) saturate(1.18) sepia(0.18)',
    brightness: 1.04,
    contrast: 1.08,
    saturate: 1.18,
    sepia: 0.18,
  },
  {
    id: 'cool_tech',
    label: 'Cool Tech',
    shortDesc: 'โทนฟ้าสะอาดตา',
    swatchGradient: 'linear-gradient(135deg, #1d4ed8 0%, #06b6d4 100%)',
    cssBase: 'brightness(1.05) contrast(1.1) saturate(0.95) hue-rotate(-8deg)',
    brightness: 1.05,
    contrast: 1.1,
    saturate: 0.95,
    coolShift: true,
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    shortDesc: 'ขาวดำคมเข้ม',
    swatchGradient: 'linear-gradient(135deg, #18181b 0%, #71717a 100%)',
    cssBase: 'brightness(1.05) contrast(1.24) grayscale(1)',
    brightness: 1.05,
    contrast: 1.24,
    saturate: 0,
    grayscale: true,
  },
];

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

/**
 * Apply preset + brightness/contrast adjustments directly on ImageData pixels so
 * every browser (including older iOS Safari where ctx.filter is ignored) bakes cleanly.
 */
function applyPixelFilter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: PhotoFilterPreset,
  extraBrightness: number,
  extraContrast: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  const totalBrightness = preset.brightness * extraBrightness;
  const totalContrast = preset.contrast * extraContrast;
  const sat = preset.saturate;
  const sepiaAmt = preset.sepia || 0;
  const isGray = Boolean(preset.grayscale);
  const isCool = Boolean(preset.coolShift);

  const isNeutral =
    Math.abs(totalBrightness - 1) < 0.005 &&
    Math.abs(totalContrast - 1) < 0.005 &&
    Math.abs(sat - 1) < 0.005 &&
    sepiaAmt === 0 &&
    !isGray &&
    !isCool;
  if (isNeutral) return;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Brightness
    r *= totalBrightness;
    g *= totalBrightness;
    b *= totalBrightness;

    // Contrast around mid-gray (128)
    r = (r - 128) * totalContrast + 128;
    g = (g - 128) * totalContrast + 128;
    b = (b - 128) * totalContrast + 128;

    // Grayscale or Saturation
    if (isGray) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma;
      g = luma;
      b = luma;
    } else if (Math.abs(sat - 1) > 0.005) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma + (r - luma) * sat;
      g = luma + (g - luma) * sat;
      b = luma + (b - luma) * sat;
    }

    // Subtle warm luxury sepia blend
    if (sepiaAmt > 0) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = r * (1 - sepiaAmt) + sr * sepiaAmt;
      g = g * (1 - sepiaAmt) + sg * sepiaAmt;
      b = b * (1 - sepiaAmt) + sb * sepiaAmt;
    }

    // Cool clinical blue shift
    if (isCool) {
      r *= 0.94;
      g *= 1.01;
      b *= 1.09;
    }

    d[i] = clampByte(r);
    d[i + 1] = clampByte(g);
    d[i + 2] = clampByte(b);
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Resize image to max 720px, bake selected filter & optional evidence stamp, and export JPEG Data URL.
 */
async function bakeFilteredPhoto(
  sourceDataUrl: string,
  preset: PhotoFilterPreset,
  extraBrightness: number,
  extraContrast: number,
  rotationDeg = 0,
  fineAngleDeg = 0,
  stampMeta?: { jobNumber: string; stageTag: string }
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ไม่สามารถโหลดรูปภาพสำหรับประมวลผลได้'));
    el.src = sourceDataUrl;
  });

  const maxSide = 720;
  const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 640) * scale));
  const h = Math.max(1, Math.round((img.height || 480) * scale));

  const normRot = ((rotationDeg % 360) + 360) % 360;
  const isQuarter = normRot === 90 || normRot === 270;
  const outW = isQuarter ? h : w;
  const outH = isQuarter ? w : h;

  const fineRad = (fineAngleDeg * Math.PI) / 180;
  const totalRad = ((normRot + fineAngleDeg) * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(fineRad));
  const absSin = Math.abs(Math.sin(fineRad));
  const coverScale =
    fineAngleDeg === 0
      ? 1
      : Math.max((outW * absCos + outH * absSin) / outW, (outW * absSin + outH * absCos) / outH);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ไม่สามารถสร้าง Canvas สำหรับแต่งรูปภาพได้');

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(totalRad);
  ctx.scale(coverScale, coverScale);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  applyPixelFilter(ctx, outW, outH, preset, extraBrightness, extraContrast);

  if (stampMeta) {
    const nowText = new Date().toLocaleString('th-TH', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const label = `#${stampMeta.jobNumber} • ${stampMeta.stageTag} • ${nowText}`;
    const fontSize = Math.max(11, Math.round(outW * 0.024));
    ctx.font = `700 ${fontSize}px Prompt, system-ui, sans-serif`;
    const metrics = ctx.measureText(label);
    const padX = Math.round(fontSize * 0.75);
    const padY = Math.round(fontSize * 0.45);
    const boxW = Math.min(outW - 16, Math.round(metrics.width + padX * 2));
    const boxH = Math.round(fontSize + padY * 2);
    const x = outW - boxW - 10;
    const y = outH - boxH - 10;

    ctx.fillStyle = 'rgba(11, 37, 69, 0.78)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, boxW, boxH, Math.round(boxH / 2));
    } else {
      ctx.rect(x, y, boxW, boxH);
    }
    ctx.fill();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + padX, y + boxH / 2 + 0.5, boxW - padX * 2);
  }

  return canvas.toDataURL('image/jpeg', 0.8);
}

function playCameraShutterSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.start();
    osc.stop(ctx.currentTime + 0.095);
  } catch {
    // Ignore audio context restriction
  }
}

export interface PremiumPhotoStudioModalProps {
  isOpen: boolean;
  initialMode: 'camera' | 'edit';
  initialImage?: string;
  title: string;
  stageTag: string;
  jobNumber: string;
  accentTone?: 'amber' | 'emerald';
  onClose: () => void;
  onConfirm: (result: { dataUrl: string; filterName: string }) => void;
}

export function PremiumPhotoStudioModal({
  isOpen,
  initialMode,
  initialImage,
  title,
  stageTag,
  jobNumber,
  accentTone = 'amber',
  onClose,
  onConfirm,
}: PremiumPhotoStudioModalProps) {
  const [step, setStep] = useState<'camera' | 'edit'>(initialMode);
  const [sourceImage, setSourceImage] = useState<string>(initialImage || '');
  const [selectedFilterId, setSelectedFilterId] = useState<string>('hospital_pro');
  const [extraBrightness, setExtraBrightness] = useState<number>(1);
  const [extraContrast, setExtraContrast] = useState<number>(1);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [fineAngleDeg, setFineAngleDeg] = useState<number>(0);
  const [includeStamp, setIncludeStamp] = useState<boolean>(true);
  const [showOriginalHold, setShowOriginalHold] = useState<boolean>(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);

  const activePreset = PHOTO_FILTERS.find((f) => f.id === selectedFilterId) || PHOTO_FILTERS[0];
  const combinedCssFilter = showOriginalHold
    ? 'none'
    : `brightness(${(activePreset.brightness * extraBrightness).toFixed(2)}) contrast(${(
        activePreset.contrast * extraContrast
      ).toFixed(2)}) ${
        activePreset.grayscale
          ? 'grayscale(1)'
          : `saturate(${activePreset.saturate.toFixed(2)})`
      }${activePreset.sepia ? ` sepia(${activePreset.sepia})` : ''}${
        activePreset.coolShift ? ' hue-rotate(-8deg)' : ''
      }`;

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }
    setStep(initialImage && initialMode === 'edit' ? 'edit' : initialMode);
    setSourceImage(initialImage || '');
    setSelectedFilterId(initialImage ? 'original' : 'hospital_pro');
    setExtraBrightness(1);
    setExtraContrast(1);
    setRotationDeg(0);
    setFineAngleDeg(0);
    setShowOriginalHold(false);
    setCameraError('');
  }, [isOpen, initialMode, initialImage, stopStream]);

  useEffect(() => {
    if (!isOpen || step !== 'camera') {
      stopStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      stopStream();
      setCameraError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด กรุณาใช้ปุ่มกล้องมือถือหรือเลือกรูปภาพแทน');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch (err: any) {
        if (!cancelled) {
          setCameraError(
            err?.name === 'NotAllowedError'
              ? 'ยังไม่ได้อนุญาตสิทธิ์ใช้งานกล้อง สามารถกดปุ่มเลือกรูปหรือเปิดกล้องอุปกรณ์ด้านล่างได้'
              : 'ไม่พบกล้องที่พร้อมใช้งานบนอุปกรณ์นี้ กรุณาเลือกไฟล์รูปภาพหรือใช้กล้องอุปกรณ์แทน'
          );
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, step, facingMode, stopStream]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    playCameraShutterSound();
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 180);

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const snapped = canvas.toDataURL('image/jpeg', 0.92);
    stopStream();
    setSourceImage(snapped);
    setRotationDeg(0);
    setFineAngleDeg(0);
    setStep('edit');
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopStream();
        setSourceImage(reader.result);
        setRotationDeg(0);
        setFineAngleDeg(0);
        setStep('edit');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetAdjustments = () => {
    setSelectedFilterId('original');
    setExtraBrightness(1);
    setExtraContrast(1);
    setRotationDeg(0);
    setFineAngleDeg(0);
    setShowOriginalHold(false);
  };

  const handleApplyAndSave = async () => {
    if (!sourceImage || saving) return;
    setSaving(true);
    try {
      const bakedUrl = await bakeFilteredPhoto(
        sourceImage,
        activePreset,
        extraBrightness,
        extraContrast,
        rotationDeg,
        fineAngleDeg,
        includeStamp ? { jobNumber, stageTag } : undefined
      );
      onConfirm({ dataUrl: bakedUrl, filterName: activePreset.label });
    } catch (err: any) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการบันทึกรูปภาพ');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const isEmerald = accentTone === 'emerald';

  return createPortal(
    <div
      className="fixed inset-0 z-[2400] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-2 sm:p-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[24px] sm:rounded-3xl bg-gradient-to-b from-[#0b172a] via-[#0d1f35] to-[#08121e] text-white border-2 border-amber-300/60 shadow-[0_28px_70px_rgba(0,0,0,0.8)] overflow-hidden max-h-[94dvh] flex flex-col font-['Prompt']"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Bar */}
        <div
          className={`px-4 py-3 sm:px-5 sm:py-3.5 border-b border-amber-300/35 flex items-center justify-between gap-3 shrink-0 ${
            isEmerald
              ? 'bg-gradient-to-r from-[#0b2545] via-[#0e3a38] to-[#0b3d2e]'
              : 'bg-gradient-to-r from-[#0a2240] via-[#123868] to-[#1e293b]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-md shrink-0">
              {step === 'camera' ? <Camera size={18} /> : <Sparkles size={18} />}
            </span>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black text-white truncate flex items-center gap-2">
                <span>{title}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 border border-amber-300/50 text-[10px] font-mono font-extrabold text-amber-200">
                  #{jobNumber}
                </span>
              </div>
              <div className="text-[11px] font-semibold text-amber-200/90 truncate">
                {step === 'camera'
                  ? 'กล้องถ่ายภาพหลักฐานแบบเรียลไทม์ • เลือกใส่ฟิลเตอร์พรีเมียมได้ทันที'
                  : 'ปรับแต่งฟิลเตอร์พรีเมียม ความสว่าง คมชัด และประทับตราหลักฐาน'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer shrink-0"
            aria-label="ปิดสตูดิโอภาพ"
          >
            <X size={18} />
          </button>
        </div>

        {/* Hidden Inputs for Gallery & Native Device Camera Fallback */}
        <input
          ref={filePickerRef}
          type="file"
          accept="image/*"
          onChange={handleFilePicked}
          className="hidden"
        />
        <input
          ref={nativeCameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFilePicked}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3">
          {/* Viewport */}
          <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-700/80 shadow-inner aspect-[16/10] sm:aspect-[4/3] max-h-[36dvh] sm:max-h-[40dvh] w-full flex items-center justify-center">
            {step === 'camera' ? (
              cameraError ? (
                <div className="p-4 text-center space-y-2.5 max-w-md">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/50 text-amber-300 flex items-center justify-center">
                    <Camera size={24} />
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-slate-200 leading-relaxed">{cameraError}</div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => nativeCameraRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-black border-0 cursor-pointer shadow-md"
                    >
                      <Camera size={15} />
                      เปิดกล้องอุปกรณ์
                    </button>
                    <button
                      type="button"
                      onClick={() => filePickerRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold border border-white/25 cursor-pointer"
                    >
                      <ImagePlus size={15} />
                      เลือกรูปจากเครื่อง
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    style={{
                      filter: combinedCssFilter,
                      transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
                    }}
                    className="w-full h-full object-cover"
                  />
                  {/* Luxury HUD Reticles */}
                  <div className="pointer-events-none absolute inset-4">
                    <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-amber-300/85 rounded-tl-md" />
                    <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-amber-300/85 rounded-tr-md" />
                    <span className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-amber-300/85 rounded-bl-md" />
                    <span className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-amber-300/85 rounded-br-md" />
                  </div>
                  <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/60 border border-amber-300/50 text-[10px] font-black text-amber-200 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    LIVE • {activePreset.label}
                  </div>
                  {shutterFlash && <div className="pointer-events-none absolute inset-0 bg-white/85" />}
                </>
              )
            ) : (
              sourceImage && (() => {
                const isQuarterPreview = Math.abs(rotationDeg % 180) === 90;
                const totalDeg = rotationDeg + fineAngleDeg;
                return (
                  <div className="relative w-full h-full flex items-center justify-center bg-slate-950 overflow-hidden">
                    <img
                      src={sourceImage}
                      alt="ตัวอย่างภาพ"
                      style={{
                        filter: combinedCssFilter,
                        transform: `rotate(${totalDeg}deg)${
                          fineAngleDeg !== 0 ? ` scale(${(1 + Math.abs(fineAngleDeg) * 0.008).toFixed(3)})` : ''
                        }`,
                        maxWidth: isQuarterPreview ? '56%' : '100%',
                        maxHeight: isQuarterPreview ? '80%' : '100%',
                      }}
                      className="object-contain transition-all duration-150"
                    />
                    {totalDeg !== 0 && (
                      <div className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-sky-500/85 border border-sky-200/70 text-[10px] font-black text-white shadow-md">
                        หมุน {totalDeg}°
                      </div>
                    )}
                    {includeStamp && (
                      <div className="pointer-events-none absolute bottom-2 right-2.5 px-2.5 py-0.5 rounded-full bg-[#0b2545]/85 border border-amber-300/80 text-[10px] font-extrabold text-amber-100 shadow-md">
                        #{jobNumber} • {stageTag}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseDown={() => setShowOriginalHold(true)}
                      onMouseUp={() => setShowOriginalHold(false)}
                      onMouseLeave={() => setShowOriginalHold(false)}
                      onTouchStart={() => setShowOriginalHold(true)}
                      onTouchEnd={() => setShowOriginalHold(false)}
                      onClick={() => setShowOriginalHold((v) => !v)}
                      className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 hover:bg-black/80 border border-white/25 text-[10px] font-bold text-white cursor-pointer"
                    >
                      <Eye size={12} className="text-amber-300" />
                      {showOriginalHold ? 'กำลังดูต้นฉบับ' : 'เทียบต้นฉบับ'}
                    </button>
                  </div>
                );
              })()
            )}
          </div>

          {/* Filter Preset Strip + Rotate 90° Quick Button */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-200/95">
              <span className="flex items-center gap-1.5">
                <Sparkles size={13} className="text-amber-300" />
                ฟิลเตอร์พรีเมียม ({activePreset.label})
              </span>
              <span className="text-slate-400 font-semibold">{activePreset.shortDesc}</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1">
              {PHOTO_FILTERS.map((preset) => {
                const isActive = preset.id === selectedFilterId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedFilterId(preset.id);
                      setShowOriginalHold(false);
                    }}
                    className={`shrink-0 flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer min-w-[70px] sm:min-w-[74px] ${
                      isActive
                        ? 'bg-amber-400/20 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                        : 'bg-white/5 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    <span
                      style={{ background: preset.swatchGradient }}
                      className="w-9 h-5 rounded-md border border-white/30 shadow-inner"
                    />
                    <span className={`text-[10px] font-extrabold whitespace-nowrap ${isActive ? 'text-amber-200' : 'text-slate-200'}`}>
                      {preset.label}
                    </span>
                  </button>
                );
              })}

              {step === 'edit' && (
                <button
                  type="button"
                  onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                  title="หมุนภาพ 90 องศา"
                  className="shrink-0 flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl border bg-sky-500/20 border-sky-300/75 hover:bg-sky-500/30 shadow-[0_0_14px_rgba(56,189,248,0.28)] cursor-pointer min-w-[72px] sm:min-w-[76px] active:scale-[0.96] transition-all"
                >
                  <span className="w-9 h-5 rounded-md bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-inner">
                    <RotateCw size={13} strokeWidth={2.5} />
                  </span>
                  <span className="text-[10px] font-extrabold text-sky-200 whitespace-nowrap">
                    หมุน 90° ({rotationDeg}°)
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Editor Sliders (Brightness, Contrast, Angle) + Watermark Stamp */}
          {step === 'edit' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl bg-white/5 border border-white/15 p-2.5 sm:p-3">
              <label className="block space-y-1 text-[11px] sm:text-xs">
                <div className="flex justify-between font-bold text-slate-200">
                  <span className="flex items-center gap-1"><SlidersHorizontal size={11} className="text-amber-300" /> ความสว่าง</span>
                  <span className="font-mono text-amber-200">{Math.round(extraBrightness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="1.3"
                  step="0.02"
                  value={extraBrightness}
                  onChange={(e) => setExtraBrightness(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block space-y-1 text-[11px] sm:text-xs">
                <div className="flex justify-between font-bold text-slate-200">
                  <span className="flex items-center gap-1"><SlidersHorizontal size={11} className="text-emerald-300" /> ความคมชัด</span>
                  <span className="font-mono text-emerald-200">{Math.round(extraContrast * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.85"
                  max="1.35"
                  step="0.02"
                  value={extraContrast}
                  onChange={(e) => setExtraContrast(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>

              <div className="space-y-1 text-[11px] sm:text-xs">
                <div className="flex items-center justify-between gap-1 font-bold text-slate-200">
                  <span className="flex items-center gap-1">
                    <RotateCw size={11} className="text-sky-300" />
                    ปรับองศา ({rotationDeg + fineAngleDeg}°)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setRotationDeg((r) => (r + 270) % 360)}
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-black text-sky-200 border-0 cursor-pointer"
                      title="หมุนซ้าย 90°"
                    >
                      -90°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-black text-sky-200 border-0 cursor-pointer"
                      title="หมุนขวา 90°"
                    >
                      +90°
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min="-45"
                  max="45"
                  step="1"
                  value={fineAngleDeg}
                  onChange={(e) => setFineAngleDeg(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeStamp}
                    onChange={(e) => setIncludeStamp(e.target.checked)}
                    className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                  />
                  <ShieldCheck size={14} className="text-amber-300" />
                  <span>ประทับตราเลข Jop &amp; เวลาบนรูปหลักฐาน</span>
                </label>

                <button
                  type="button"
                  onClick={handleResetAdjustments}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-slate-200 border-0 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  รีเซ็ตค่าทั้งหมด
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Bottom Action Bar (Always Visible Without Scrolling) */}
        <div className="shrink-0 border-t border-white/15 bg-[#08121e]/95 px-3.5 py-2.5 sm:px-5 sm:py-3">
          {step === 'camera' ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => filePickerRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold border border-white/20 cursor-pointer"
                >
                  <ImagePlus size={15} className="text-amber-300" />
                  เลือกรูป
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold border border-white/20 cursor-pointer"
                >
                  <SwitchCamera size={15} className="text-sky-300" />
                  สลับกล้อง
                </button>
              </div>

              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleCaptureFrame}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-105 text-slate-950 text-xs sm:text-sm font-black border-2 border-amber-200 shadow-[0_10px_28px_-6px_rgba(245,158,11,0.75)] cursor-pointer disabled:opacity-40 active:scale-[0.97] transition-all"
              >
                <Camera size={17} />
                <span>กดถ่ายภาพ</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('camera')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold border border-white/20 cursor-pointer"
                >
                  <Camera size={14} className="text-amber-300" />
                  ถ่ายใหม่
                </button>
                <button
                  type="button"
                  onClick={() => filePickerRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold border border-white/20 cursor-pointer"
                >
                  <ImagePlus size={14} className="text-sky-300" />
                  เปลี่ยนรูป
                </button>
              </div>

              <button
                type="button"
                disabled={saving || !sourceImage}
                onClick={handleApplyAndSave}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs sm:text-sm font-black border border-emerald-300/75 shadow-[0_10px_26px_-6px_rgba(16,185,129,0.75)] cursor-pointer disabled:opacity-50 active:scale-[0.98]"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} className="text-amber-300" />}
                <span>{saving ? 'กำลังประมวลผลภาพ...' : 'ยืนยันใช้รูปภาพนี้'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export interface PhotoLightboxModalProps {
  imageUrl: string | null;
  title: string;
  filterLabel?: string;
  readOnly?: boolean;
  onClose: () => void;
  onEditFilter?: () => void;
}

export function PhotoLightboxModal({
  imageUrl,
  title,
  filterLabel,
  readOnly,
  onClose,
  onEditFilter,
}: PhotoLightboxModalProps) {
  if (!imageUrl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2450] flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl bg-slate-900 border-2 border-amber-300/60 overflow-hidden shadow-2xl flex flex-col max-h-[92dvh] font-['Prompt']"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#0b2545] border-b border-amber-300/40 flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-black truncate">{title}</span>
            {filterLabel && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-[10px] font-extrabold text-amber-200 shrink-0">
                {filterLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!readOnly && onEditFilter && (
              <button
                type="button"
                onClick={onEditFilter}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black border-0 cursor-pointer"
              >
                <Sparkles size={13} />
                ปรับฟิลเตอร์ / เปลี่ยนรูป
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <div className="p-3 sm:p-5 bg-black flex items-center justify-center flex-1 min-h-0 overflow-auto">
          <img src={imageUrl} alt={title} className="max-w-full max-h-[75dvh] rounded-xl object-contain" />
        </div>
      </div>
    </div>,
    document.body
  );
}
