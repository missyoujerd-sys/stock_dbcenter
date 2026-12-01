import React from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { JobRecord, getJobBucket } from '../services/jobSearchService';
import { renderCode128BPngDataUrl } from '../utils/code128';

export interface JobEvidencePdfProps {
  job: JobRecord;
  operatorOverride?: string;
  returnerOverride?: string;
  noteOverride?: string;
  acceptPhotoOverride?: string;
  completePhotoOverride?: string;
  companyFallbackName?: string;
}

const HOSPITAL_LOGO_SRC = '/โลโก้ ร.พ.png';

function sanitizeFilenamePart(value: string): string {
  return String(value || 'record')
    .trim()
    .replace(/[\\/:*?"<>|#\s]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'record';
}

function cleanDisplay(value?: string, fallback = '-'): string {
  const clean = (value || '').trim();
  return clean && clean !== '-' ? clean : fallback;
}

/**
 * Wait for all images inside the off-screen A4 sheet to decode before rasterizing.
 */
async function waitForImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      try {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
            setTimeout(done, 2500);
          });
        }
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
      } catch {
        // Ignore broken/restricted image decode errors
      }
    })
  );
}

/**
 * Capture the off-screen A4 evidence node cleanly and download an A4 PDF file.
 * Strips Tailwind v4 stylesheets in the cloned document so oklch() CSS tokens
 * never trigger html2canvas color-parser errors while preserving Prompt fonts.
 */
export async function exportJobEvidencePdf(
  element: HTMLElement | null,
  job: JobRecord
): Promise<void> {
  if (!element) {
    throw new Error('ไม่พบแม่แบบเอกสารสำหรับสร้าง PDF');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }
  await waitForImages(element);

  const captureWidth = 794;
  const captureHeight = Math.max(1122, element.scrollHeight || 1122);

  const canvas = await html2canvas(element, {
    scale: 2.5,
    useCORS: true,
    allowTaint: false,
    logging: false,
    backgroundColor: '#ffffff',
    width: captureWidth,
    height: captureHeight,
    windowWidth: captureWidth,
    windowHeight: captureHeight,
    scrollX: 0,
    scrollY: 0,
    onclone: (clonedDoc) => {
      // Hide cloned app root and bring off-screen A4 wrapper to (0,0) inside html2canvas's isolated iframe
      const clonedRoot = clonedDoc.getElementById('root');
      if (clonedRoot) clonedRoot.style.display = 'none';
      const offscreenWrapper = clonedDoc.querySelector('[data-pdf-offscreen]') as HTMLElement | null;
      if (offscreenWrapper) {
        offscreenWrapper.style.position = 'fixed';
        offscreenWrapper.style.left = '0';
        offscreenWrapper.style.top = '0';
        offscreenWrapper.style.zIndex = '99999';
        offscreenWrapper.style.opacity = '1';
      }

      // Remove non-font stylesheets (e.g. Tailwind v4 oklch CSS) so html2canvas parses only pure inline hex/rgba
      clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
        if (node.tagName === 'LINK') {
          const href = (node as HTMLLinkElement).href || '';
          if (href.includes('fonts.googleapis.com') || href.includes('fonts.gstatic.com')) {
            return;
          }
        }
        node.remove();
      });

      const resetStyle = clonedDoc.createElement('style');
      resetStyle.textContent = `
        * { box-sizing: border-box; font-family: "Prompt", "Sarabun", system-ui, -apple-system, sans-serif; }
        html, body { margin: 0; padding: 0; background: #ffffff !important; color: #0f172a !important; }
      `;
      clonedDoc.head.appendChild(resetStyle);
    },
  });

  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const ratio = canvas.height / canvas.width;

  let renderW = pageWidth;
  let renderH = pageWidth * ratio;
  if (renderH > pageHeight) {
    renderH = pageHeight;
    renderW = pageHeight / ratio;
  }

  const offsetX = (pageWidth - renderW) / 2;
  const offsetY = (pageHeight - renderH) / 2;
  pdf.addImage(imgData, 'PNG', offsetX, offsetY, renderW, renderH, undefined, 'FAST');

  const safeJobNo = sanitizeFilenamePart(job.jobNumber || job.id);
  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  pdf.save(`หลักฐานงานซ่อม_${safeJobNo}_${dateStamp}.pdf`);
}

const STATUS_STYLE_MAP = {
  waiting: {
    pillBg: '#fef3c7',
    pillBorder: '#f59e0b',
    pillText: '#92400e',
    cardBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
    cardBorder: '#f59e0b',
    accentText: '#b45309',
    badgeBg: '#f59e0b',
    badgeText: '#0f172a',
    label: 'รอรับเคส',
    stepColor: '#f59e0b',
  },
  in_progress: {
    pillBg: '#dbeafe',
    pillBorder: '#3b82f6',
    pillText: '#1e40af',
    cardBg: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
    cardBorder: '#3b82f6',
    accentText: '#1d4ed8',
    badgeBg: '#2563eb',
    badgeText: '#ffffff',
    label: 'กำลังดำเนินการ',
    stepColor: '#2563eb',
  },
  completed: {
    pillBg: '#d1fae5',
    pillBorder: '#10b981',
    pillText: '#065f46',
    cardBg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
    cardBorder: '#10b981',
    accentText: '#047857',
    badgeBg: '#059669',
    badgeText: '#ffffff',
    label: 'จบงานแล้ว',
    stepColor: '#059669',
  },
} as const;

/**
 * Pure inline-styled A4 Royal Government Luxury Evidence Sheet for Partner Repair Jobs.
 */
export const JobEvidencePdfSheet = React.forwardRef<HTMLDivElement, JobEvidencePdfProps>(
  (
    {
      job,
      operatorOverride,
      returnerOverride,
      noteOverride,
      acceptPhotoOverride,
      completePhotoOverride,
      companyFallbackName,
    },
    ref
  ) => {
    const bucket = getJobBucket(job);
    const statusTheme = STATUS_STYLE_MAP[bucket];

    const acceptPhotoUrl = (acceptPhotoOverride || job.acceptedPhoto || job.partnerActivity?.acceptedPhoto || '').trim();
    const completePhotoUrl = (completePhotoOverride || job.completedPhoto || job.partnerActivity?.completedPhoto || '').trim();

    const companyDisplay = cleanDisplay(job.companyName || companyFallbackName);
    const reporterDisplay = cleanDisplay(job.reporterName, 'ไม่ได้ระบุชื่อผู้แจ้ง');
    const acceptedDisplay = cleanDisplay(
      operatorOverride || job.partnerActivity?.acceptedBy || job.assignedTech,
      bucket === 'waiting' ? 'รอคู่ค้ารับเคส' : '-'
    );
    const returnerDisplay = cleanDisplay(
      returnerOverride || job.partnerActivity?.completedBy || job.returnerName || job.staffReceiptName,
      bucket === 'completed' ? 'เสร็จสิ้น' : 'รอดำเนินการ'
    );
    const noteDisplay = cleanDisplay(
      noteOverride || job.solution || job.partnerActivity?.lastNote || job.statusDetail
    );
    const completedDateDisplay = cleanDisplay(job.returnDate || job.staffReceiptDate);

    const printedAt = new Date().toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const sigReporterName = reporterDisplay !== 'ไม่ได้ระบุชื่อผู้แจ้ง' ? reporterDisplay : '';
    const sigPartnerName =
      returnerDisplay !== 'รอดำเนินการ' && returnerDisplay !== 'เสร็จสิ้น'
        ? returnerDisplay
        : acceptedDisplay !== 'รอคู่ค้ารับเคส' && acceptedDisplay !== '-'
        ? acceptedDisplay
        : '';

    const rawBarcodeText = cleanDisplay(job.jobNumber || job.id, '000000').replace(/^#/, '');
    const barcode = renderCode128BPngDataUrl(rawBarcodeText, 3, 76);

    const centeredPillBase: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      lineHeight: 1.05,
      textAlign: 'center',
    };

    return (
      <div
        ref={ref}
        style={{
          width: '794px',
          minHeight: '1122px',
          background: '#ffffff',
          color: '#0f172a',
          position: 'relative',
          overflow: 'hidden',
          fontFamily: '"Prompt", "Sarabun", sans-serif',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Subtle Centered Official Watermark */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        >
          <img
            src={HOSPITAL_LOGO_SRC}
            alt=""
            style={{ width: '410px', opacity: 0.06, objectFit: 'contain' }}
          />
        </div>

        {/* Main Content */}
        <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Royal Navy + Ministry Emerald Header Bar with Gold Trim */}
          <div
            style={{
              background: 'linear-gradient(135deg, #091e3a 0%, #123868 58%, #0b3d2e 100%)',
              padding: '22px 32px',
              borderBottom: '4px solid #f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '74px',
                  height: '74px',
                  borderRadius: '16px',
                  background: '#ffffff',
                  padding: '5px',
                  border: '2.5px solid #fcd34d',
                  boxShadow: '0 8px 20px rgba(0, 0, 0, 0.32)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <img
                  src={HOSPITAL_LOGO_SRC}
                  alt="ตราโรงพยาบาลนครพิงค์"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: '#fde68a',
                    letterSpacing: '1.6px',
                    textTransform: 'uppercase',
                    marginBottom: '2px',
                  }}
                >
                  NAKORNPING HOSPITAL • OFFICIAL REPAIR EVIDENCE
                </div>
                <div
                  style={{
                    fontSize: '18.5px',
                    fontWeight: 900,
                    color: '#ffffff',
                    lineHeight: 1.25,
                    letterSpacing: '0.2px',
                  }}
                >
                  เอกสารหลักฐานการซ่อมบำรุงอุปกรณ์ (บริษัทคู่ค้า)
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#e2e8f0',
                    marginTop: '3px',
                  }}
                >
                  โรงพยาบาลนครพิงค์ จังหวัดเชียงใหม่ • กระทรวงสาธารณสุข
                </div>
              </div>
            </div>

            <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: '#ffffff',
                  border: '2px solid #fbbf24',
                  borderRadius: '12px',
                  padding: '6px 10px 6px',
                }}
              >
                {barcode.dataUrl && (
                  <img
                    src={barcode.dataUrl}
                    alt={`Barcode ${barcode.encodedText}`}
                    style={{ width: '166px', height: '34px', display: 'block' }}
                  />
                )}
                <div
                  style={{
                    marginTop: '3px',
                    fontFamily: 'ui-monospace, Consolas, monospace',
                    fontSize: '12px',
                    fontWeight: 900,
                    color: '#0b2545',
                    letterSpacing: '1.2px',
                    lineHeight: 1.15,
                    textAlign: 'center',
                  }}
                >
                  #{barcode.encodedText}
                </div>
              </div>
              <div
                style={{
                  fontSize: '9.5px',
                  fontWeight: 600,
                  color: '#e2e8f0',
                  marginTop: '4px',
                  textAlign: 'center',
                }}
              >
                ยิงบาร์โค้ดค้นหา • พิมพ์: {printedAt}
              </div>
            </div>
          </div>

          {/* Inner Body */}
          <div style={{ padding: '20px 32px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Top Company & Status Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '10px 16px',
                borderRadius: '14px',
                background: 'linear-gradient(90deg, #f8fafc 0%, #eff6ff 100%)',
                border: '1.5px solid #cbd5e1',
              }}
            >
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                  บริษัทคู่ค้า / ผู้ดูแลให้ ร.พ.
                </div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#0b2545', marginTop: '1px' }}>
                  {companyDisplay}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <span
                  style={{
                    ...centeredPillBase,
                    padding: '3px 13px 7px',
                    borderRadius: '999px',
                    background: statusTheme.pillBg,
                    border: `1.5px solid ${statusTheme.pillBorder}`,
                    color: statusTheme.pillText,
                    fontSize: '12px',
                    fontWeight: 900,
                  }}
                >
                  สถานะ: {job.status || job.stageLabel}
                </span>
                {bucket === 'completed' && (
                  <span
                    style={{
                      ...centeredPillBase,
                      padding: '3px 12px 7px',
                      borderRadius: '999px',
                      background: '#065f46',
                      color: '#fef08a',
                      border: '1.5px solid #10b981',
                      fontSize: '11px',
                      fontWeight: 800,
                    }}
                  >
                    บันทึกฐานข้อมูล รพ.แล้ว
                  </span>
                )}
              </div>
            </div>

            {/* 3-Step Timeline Bar */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '10px',
                padding: '11px 14px',
                borderRadius: '14px',
                background: '#ffffff',
                border: '1.5px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 900,
                    lineHeight: 1,
                    paddingBottom: '2px',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  1
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#1e1b4b' }}>แจ้งซ่อมจาก รพ.</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {cleanDisplay(job.reportedDate)} • {reporterDisplay}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    background: bucket !== 'waiting' ? '#2563eb' : '#f59e0b',
                    color: bucket !== 'waiting' ? '#ffffff' : '#0f172a',
                    fontSize: '12px',
                    fontWeight: 900,
                    lineHeight: 1,
                    paddingBottom: '2px',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  2
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#0f172a' }}>รับเคส / กำลังซ่อม</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {acceptedDisplay}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    background: bucket === 'completed' ? '#059669' : '#cbd5e1',
                    color: bucket === 'completed' ? '#ffffff' : '#475569',
                    fontSize: '12px',
                    fontWeight: 900,
                    lineHeight: 1,
                    paddingBottom: '2px',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  3
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#0f172a' }}>ซ่อมเสร็จ / จบงาน</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {completedDateDisplay}
                    {returnerDisplay !== 'รอดำเนินการ' && returnerDisplay !== 'เสร็จสิ้น'
                      ? ` • ${returnerDisplay}`
                      : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: Equipment Specifications Grid */}
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  color: '#0b2545',
                  letterSpacing: '0.6px',
                  textTransform: 'uppercase',
                  marginBottom: '7px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '2px', background: '#f59e0b' }} />
                ข้อมูลครุภัณฑ์และอุปกรณ์ที่ส่งซ่อม
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ padding: '10px 14px', borderRadius: '12px', background: '#f8fafc', border: '1.5px solid #cbd5e1' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b' }}>รุ่น / รายการอุปกรณ์</div>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#0f172a', marginTop: '2px', wordBreak: 'break-word' }}>
                    {cleanDisplay(job.equipmentModel)}
                  </div>
                </div>

                <div style={{ padding: '10px 14px', borderRadius: '12px', background: '#f8fafc', border: '1.5px solid #cbd5e1' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b' }}>หมายเลขครุภัณฑ์</div>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#0f172a', marginTop: '2px', wordBreak: 'break-word' }}>
                    {cleanDisplay(job.assetNumber)}
                  </div>
                </div>

                <div style={{ padding: '10px 14px', borderRadius: '12px', background: '#eff6ff', border: '1.5px solid #93c5fd' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#1d4ed8' }}>Serial Number (S/N)</div>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 900,
                      color: '#1e3a8a',
                      fontFamily: 'ui-monospace, Consolas, monospace',
                      marginTop: '2px',
                      wordBreak: 'break-all',
                    }}
                  >
                    {cleanDisplay(job.serialNumber)}
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '12px',
                    background: job.isWarranty ? '#ecfdf5' : '#fff1f2',
                    border: `1.5px solid ${job.isWarranty ? '#6ee7b7' : '#fda4af'}`,
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 800, color: job.isWarranty ? '#047857' : '#be123c' }}>
                    การรับประกันอุปกรณ์
                  </div>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 900,
                      color: job.isWarranty ? '#065f46' : '#9f1239',
                      marginTop: '2px',
                    }}
                  >
                    {job.isWarranty ? 'อยู่ในระยะรับประกัน' : 'พ้นระยะรับประกัน'}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Problem & Solution Details */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div
                style={{
                  padding: '12px 15px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)',
                  border: '1.5px solid #fda4af',
                  minHeight: '105px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#be123c', marginBottom: '5px' }}>
                  อาการเสีย / รายละเอียดปัญหา
                </div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#4c0519', lineHeight: 1.55, wordBreak: 'break-word' }}>
                  {cleanDisplay(job.problemDescription)}
                </div>
              </div>

              <div
                style={{
                  padding: '12px 15px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%)',
                  border: '1.5px solid #6ee7b7',
                  minHeight: '105px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#047857', marginBottom: '5px' }}>
                  รายละเอียดการซ่อม / อะไหล่ที่เปลี่ยน / หมายเหตุจบงาน
                </div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#064e3b', lineHeight: 1.55, wordBreak: 'break-word' }}>
                  {noteDisplay}
                </div>
              </div>
            </div>

            {/* Section 3: Status-Colored Reporter & Returner Verification Cards */}
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  color: '#0b2545',
                  letterSpacing: '0.6px',
                  textTransform: 'uppercase',
                  marginBottom: '7px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '2px', background: '#10b981' }} />
                ข้อมูลผู้รับผิดชอบและประวัติการส่งมอบงาน
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                {/* Reporter Card (Indigo) */}
                <div
                  style={{
                    boxSizing: 'border-box',
                    padding: '13px 16px',
                    borderRadius: '14px',
                    background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                    border: '2px solid #818cf8',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 900, color: '#312e81' }}>ผู้แจ้งซ่อม</span>
                    <span
                      style={{
                        ...centeredPillBase,
                        padding: '2px 10px 6px',
                        borderRadius: '999px',
                        background: '#4f46e5',
                        color: '#ffffff',
                        fontSize: '10px',
                        fontWeight: 800,
                      }}
                    >
                      แจ้งซ่อม รพ.
                    </span>
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#1e1b4b', wordBreak: 'break-word' }}>
                    {reporterDisplay}
                  </div>
                  <div
                    style={{
                      boxSizing: 'border-box',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '100%',
                      padding: '4px 12px 8px',
                      lineHeight: 1.05,
                      textAlign: 'center',
                      borderRadius: '8px',
                      background: 'rgba(255,255,255,0.85)',
                      border: '1px solid #a5b4fc',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#312e81',
                    }}
                  >
                    วันที่แจ้งซ่อม: {cleanDisplay(job.reportedDate)}
                  </div>
                </div>

                {/* Returner Card (Dynamic Status Color) */}
                <div
                  style={{
                    boxSizing: 'border-box',
                    padding: '13px 16px',
                    borderRadius: '14px',
                    background: statusTheme.cardBg,
                    border: `2px solid ${statusTheme.cardBorder}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 900, color: statusTheme.accentText }}>
                      ผู้ส่งคืนจบงาน
                    </span>
                    <span
                      style={{
                        ...centeredPillBase,
                        padding: '2px 10px 6px',
                        borderRadius: '999px',
                        background: statusTheme.badgeBg,
                        color: statusTheme.badgeText,
                        fontSize: '10px',
                        fontWeight: 800,
                      }}
                    >
                      {statusTheme.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a', wordBreak: 'break-word' }}>
                    {returnerDisplay}
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: statusTheme.accentText }}>
                    ช่างผู้รับเคส: <strong style={{ color: '#0f172a' }}>{acceptedDisplay}</strong>
                  </div>
                  <div
                    style={{
                      boxSizing: 'border-box',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '100%',
                      padding: '4px 12px 8px',
                      lineHeight: 1.05,
                      textAlign: 'center',
                      borderRadius: '8px',
                      background: 'rgba(255,255,255,0.88)',
                      border: `1px solid ${statusTheme.cardBorder}`,
                      fontSize: '11px',
                      fontWeight: 800,
                      color: statusTheme.accentText,
                    }}
                  >
                    วันที่จบงาน: {completedDateDisplay}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3.5: Repair Evidence Photos (If Present) */}
            {(acceptPhotoUrl || completePhotoUrl) && (
              <div>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 900,
                    color: '#0b2545',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                    marginBottom: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '2px', background: '#f59e0b' }} />
                  ภาพถ่ายหลักฐานการดำเนินงาน (รับเคส / ส่งคืนจบงาน)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: '12px',
                      background: '#fffbeb',
                      border: '1.5px solid #fcd34d',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 900, color: '#92400e', marginBottom: '5px' }}>
                      1. ภาพถ่ายตอนรับเคส
                    </div>
                    {acceptPhotoUrl ? (
                      <img
                        src={acceptPhotoUrl}
                        alt="ภาพถ่ายตอนรับเคส"
                        style={{
                          width: '100%',
                          height: '96px',
                          objectFit: 'contain',
                          borderRadius: '8px',
                          background: '#0f172a',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div style={{ height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#94a3b8' }}>
                        - ไม่มีภาพถ่าย -
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: '12px',
                      background: '#ecfdf5',
                      border: '1.5px solid #6ee7b7',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 900, color: '#065f46', marginBottom: '5px' }}>
                      2. ภาพถ่ายตอนส่งคืนจบงาน
                    </div>
                    {completePhotoUrl ? (
                      <img
                        src={completePhotoUrl}
                        alt="ภาพถ่ายตอนส่งคืนจบงาน"
                        style={{
                          width: '100%',
                          height: '96px',
                          objectFit: 'contain',
                          borderRadius: '8px',
                          background: '#0f172a',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div style={{ height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#94a3b8' }}>
                        - ไม่มีภาพถ่าย -
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Section 4: Signature Evidence Boxes */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: 'auto', paddingTop: '6px' }}>
              <div
                style={{
                  padding: '12px 16px 14px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1.5px solid #cbd5e1',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#1e3a8a', marginBottom: '34px' }}>
                  ลงชื่อผู้แจ้งซ่อม / ผู้รับมอบเครื่องคืน (โรงพยาบาล)
                </div>
                <div style={{ borderBottom: '1.5px dashed #94a3b8', width: '84%', margin: '0 auto 6px' }} />
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>
                  ({sigReporterName || '................................................................'})
                </div>
                <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#64748b', marginTop: '3px' }}>
                  วันที่ {cleanDisplay(job.reportedDate, '........../........../................')}
                </div>
              </div>

              <div
                style={{
                  padding: '12px 16px 14px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1.5px solid #cbd5e1',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#065f46', marginBottom: '34px' }}>
                  ลงชื่อช่างผู้ซ่อม / ผู้ส่งคืนจบงาน (บริษัทคู่ค้า)
                </div>
                <div style={{ borderBottom: '1.5px dashed #94a3b8', width: '84%', margin: '0 auto 6px' }} />
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>
                  ({sigPartnerName || '................................................................'})
                </div>
                <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#64748b', marginTop: '3px' }}>
                  วันที่ {completedDateDisplay !== '-' ? completedDateDisplay : '........../........../................'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Official Document Footer */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            padding: '10px 32px',
            background: '#f8fafc',
            borderTop: '2px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '10px',
            fontWeight: 700,
            color: '#64748b',
          }}
        >
          <span>
            รหัสอ้างอิง: JOB-{job.jobNumber || job.id} • แหล่งข้อมูล: {job.source.toUpperCase()}
          </span>
          <span>ระบบบริหารจัดการงานซ่อมบำรุงบริษัทคู่ค้า • โรงพยาบาลนครพิงค์</span>
        </div>
      </div>
    );
  }
);

JobEvidencePdfSheet.displayName = 'JobEvidencePdfSheet';
