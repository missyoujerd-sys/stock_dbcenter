import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, FileDown, Loader2, X, FileText } from 'lucide-react';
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
          boxSizing: 'border-box',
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
          border: '2px solid #0b2545',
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
            style={{ width: '380px', opacity: 0.055, objectFit: 'contain' }}
          />
        </div>

        {/* Main Content */}
        <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Official Thai Government Header Bar (Royal Navy + Ministry Emerald + Gold Trim) */}
          <div
            style={{
              background: 'linear-gradient(135deg, #091e3a 0%, #123868 58%, #0b3d2e 100%)',
              padding: '15px 26px',
              borderBottom: '4px solid #f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '66px',
                  height: '66px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  padding: '4px',
                  border: '2.5px solid #fcd34d',
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.3)',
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
                    letterSpacing: '0.6px',
                    marginBottom: '2px',
                  }}
                >
                  ส่วนราชการ : โรงพยาบาลนครพิงค์ จังหวัดเชียงใหม่ • กระทรวงสาธารณสุข
                </div>
                <div
                  style={{
                    fontSize: '15.5px',
                    fontWeight: 900,
                    color: '#ffffff',
                    lineHeight: 1.25,
                    letterSpacing: '0.1px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  บันทึกหลักฐานการซ่อมบำรุงและส่งมอบครุภัณฑ์ (บริษัทคู่ค้า)
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#e2e8f0',
                    marginTop: '2px',
                  }}
                >
                  กลุ่มงานเทคโนโลยีสารสนเทศ • เอกสารตรวจสอบทางราชการ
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
                  borderRadius: '10px',
                  padding: '5px 9px 4px',
                }}
              >
                {barcode.dataUrl && (
                  <img
                    src={barcode.dataUrl}
                    alt={`Barcode ${barcode.encodedText}`}
                    style={{ width: '158px', height: '30px', display: 'block' }}
                  />
                )}
                <div
                  style={{
                    marginTop: '2px',
                    fontFamily: 'ui-monospace, Consolas, monospace',
                    fontSize: '11.5px',
                    fontWeight: 900,
                    color: '#0b2545',
                    letterSpacing: '1.1px',
                    lineHeight: 1.1,
                    textAlign: 'center',
                  }}
                >
                  #{barcode.encodedText}
                </div>
              </div>
              <div
                style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  color: '#e2e8f0',
                  marginTop: '3px',
                  textAlign: 'center',
                }}
              >
                สแกนบาร์โค้ดค้นหา • พิมพ์: {printedAt}
              </div>
            </div>
          </div>

          {/* Inner Official Body */}
          <div style={{ padding: '14px 26px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Compact Official Memo Header + Status Badges */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '8px 14px',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1.5px solid #94a3b8',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#475569' }}>
                  หน่วยงาน / บริษัทผู้ดูแลให้ ร.พ. :{' '}
                </span>
                <span style={{ fontSize: '13.5px', fontWeight: 900, color: '#0b2545' }}>
                  {companyDisplay}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span
                  style={{
                    ...centeredPillBase,
                    padding: '2px 11px 6px',
                    borderRadius: '999px',
                    background: statusTheme.pillBg,
                    border: `1.5px solid ${statusTheme.pillBorder}`,
                    color: statusTheme.pillText,
                    fontSize: '11px',
                    fontWeight: 900,
                  }}
                >
                  สถานะ: {job.status || job.stageLabel}
                </span>
                {bucket === 'completed' && (
                  <span
                    style={{
                      ...centeredPillBase,
                      padding: '2px 10px 6px',
                      borderRadius: '999px',
                      background: '#065f46',
                      color: '#fef08a',
                      border: '1.5px solid #10b981',
                      fontSize: '10.5px',
                      fontWeight: 800,
                    }}
                  >
                    บันทึกฐานข้อมูล รพ.แล้ว
                  </span>
                )}
              </div>
            </div>

            {/* Compact 3-Step Timeline Bar */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '8px',
                padding: '7px 12px',
                borderRadius: '10px',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '11px',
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
                  <div style={{ fontSize: '10.5px', fontWeight: 900, color: '#1e1b4b' }}>แจ้งซ่อมจาก รพ.</div>
                  <div style={{ fontSize: '9.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {cleanDisplay(job.reportedDate)} • {reporterDisplay}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    background: bucket !== 'waiting' ? '#2563eb' : '#f59e0b',
                    color: bucket !== 'waiting' ? '#ffffff' : '#0f172a',
                    fontSize: '11px',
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
                  <div style={{ fontSize: '10.5px', fontWeight: 900, color: '#0f172a' }}>รับเคส / กำลังซ่อม</div>
                  <div style={{ fontSize: '9.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {acceptedDisplay}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '999px',
                    background: bucket === 'completed' ? '#059669' : '#cbd5e1',
                    color: bucket === 'completed' ? '#ffffff' : '#475569',
                    fontSize: '11px',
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
                  <div style={{ fontSize: '10.5px', fontWeight: 900, color: '#0f172a' }}>ซ่อมเสร็จ / จบงาน</div>
                  <div style={{ fontSize: '9.5px', fontWeight: 600, color: '#475569', wordBreak: 'break-word' }}>
                    {completedDateDisplay}
                    {returnerDisplay !== 'รอดำเนินการ' && returnerDisplay !== 'เสร็จสิ้น'
                      ? ` • ${returnerDisplay}`
                      : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: Compact Official Government Details Table */}
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  color: '#0b2545',
                  marginBottom: '5px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '2px', background: '#0b2545' }} />
                ข้อ 1. รายละเอียดครุภัณฑ์และผลการดำเนินการซ่อมบำรุง
              </div>

              <div
                style={{
                  border: '1.5px solid #0b2545',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  background: '#ffffff',
                }}
              >
                {/* Row 1: Equipment, Asset No, S/N, Warranty */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr 1fr 0.9fr', borderBottom: '1px solid #cbd5e1' }}>
                  <div style={{ padding: '6px 10px', borderRight: '1px solid #cbd5e1' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b' }}>รุ่น / รายการอุปกรณ์</div>
                    <div style={{ fontSize: '12px', fontWeight: 900, color: '#0f172a', wordBreak: 'break-word' }}>
                      {cleanDisplay(job.equipmentModel)}
                    </div>
                  </div>
                  <div style={{ padding: '6px 10px', borderRight: '1px solid #cbd5e1' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b' }}>หมายเลขครุภัณฑ์</div>
                    <div style={{ fontSize: '12px', fontWeight: 900, color: '#0f172a', wordBreak: 'break-word' }}>
                      {cleanDisplay(job.assetNumber)}
                    </div>
                  </div>
                  <div style={{ padding: '6px 10px', borderRight: '1px solid #cbd5e1', background: '#f8fafc' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#1d4ed8' }}>Serial Number (S/N)</div>
                    <div
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 900,
                        color: '#1e3a8a',
                        fontFamily: 'ui-monospace, Consolas, monospace',
                        wordBreak: 'break-all',
                      }}
                    >
                      {cleanDisplay(job.serialNumber)}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '6px 10px',
                      background: job.isWarranty ? '#f0fdf4' : '#fff1f2',
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: job.isWarranty ? '#047857' : '#be123c' }}>
                      การรับประกัน
                    </div>
                    <div
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 900,
                        color: job.isWarranty ? '#065f46' : '#9f1239',
                      }}
                    >
                      {job.isWarranty ? 'อยู่ในระยะรับประกัน' : 'พ้นระยะรับประกัน'}
                    </div>
                  </div>
                </div>

                {/* Row 2: Problem & Solution (Compact) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                  <div style={{ padding: '7px 10px', borderRight: '1px solid #cbd5e1', background: '#fff5f6' }}>
                    <div style={{ fontSize: '9.5px', fontWeight: 900, color: '#be123c', marginBottom: '2px' }}>
                      อาการเสีย / รายละเอียดปัญหาที่รับแจ้ง
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#4c0519', lineHeight: 1.4, wordBreak: 'break-word' }}>
                      {cleanDisplay(job.problemDescription)}
                    </div>
                  </div>
                  <div style={{ padding: '7px 10px', background: '#f0fdf9' }}>
                    <div style={{ fontSize: '9.5px', fontWeight: 900, color: '#047857', marginBottom: '2px' }}>
                      รายละเอียดการซ่อม / อะไหล่ที่เปลี่ยน / หมายเหตุจบงาน
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#064e3b', lineHeight: 1.4, wordBreak: 'break-word' }}>
                      {noteDisplay}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Status-Colored Reporter & Returner Summary Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {/* Reporter Card (Indigo) */}
              <div
                style={{
                  boxSizing: 'border-box',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                  border: '1.5px solid #818cf8',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '4px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 900, color: '#312e81' }}>ผู้แจ้งซ่อม</span>
                  <span
                    style={{
                      ...centeredPillBase,
                      padding: '2px 9px 5px',
                      borderRadius: '999px',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '9.5px',
                      fontWeight: 800,
                    }}
                  >
                    แจ้งซ่อม รพ.
                  </span>
                </div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#1e1b4b', wordBreak: 'break-word' }}>
                  {reporterDisplay}
                </div>
                <div
                  style={{
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '100%',
                    padding: '3px 10px 6px',
                    lineHeight: 1.05,
                    textAlign: 'center',
                    borderRadius: '7px',
                    background: 'rgba(255,255,255,0.88)',
                    border: '1px solid #a5b4fc',
                    fontSize: '10px',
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
                  padding: '8px 12px',
                  borderRadius: '10px',
                  background: statusTheme.cardBg,
                  border: `1.5px solid ${statusTheme.cardBorder}`,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '4px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 900, color: statusTheme.accentText }}>
                    ผู้ส่งคืนจบงาน
                  </span>
                  <span
                    style={{
                      ...centeredPillBase,
                      padding: '2px 9px 5px',
                      borderRadius: '999px',
                      background: statusTheme.badgeBg,
                      color: statusTheme.badgeText,
                      fontSize: '9.5px',
                      fontWeight: 800,
                    }}
                  >
                    {statusTheme.label}
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 900, color: '#0f172a', wordBreak: 'break-word' }}>
                    {returnerDisplay}
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: statusTheme.accentText }}>
                    ช่างรับเคส: <strong style={{ color: '#0f172a' }}>{acceptedDisplay}</strong>
                  </span>
                </div>
                <div
                  style={{
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '100%',
                    padding: '3px 10px 6px',
                    lineHeight: 1.05,
                    textAlign: 'center',
                    borderRadius: '7px',
                    background: 'rgba(255,255,255,0.9)',
                    border: `1px solid ${statusTheme.cardBorder}`,
                    fontSize: '10px',
                    fontWeight: 800,
                    color: statusTheme.accentText,
                  }}
                >
                  วันที่จบงาน: {completedDateDisplay}
                </div>
              </div>
            </div>

            {/* Section 2: LARGE Crystal-Clear Photo Evidence Showcase (Main Focal Section) */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  color: '#0b2545',
                  marginBottom: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '2px', background: '#f59e0b' }} />
                  ข้อ 2. ภาพถ่ายหลักฐานประกอบการซ่อมบำรุงและตรวจรับครุภัณฑ์
                </span>
                <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748b' }}>
                  ภาพหลักฐานยืนยันสภาพเครื่องและหมายเลขครุภัณฑ์
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', flex: 1 }}>
                {/* Photo 1: Accept Case */}
                <div
                  style={{
                    boxSizing: 'border-box',
                    padding: '8px',
                    borderRadius: '12px',
                    background: '#fffdf7',
                    border: '2px solid #f59e0b',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div
                    style={{
                      ...centeredPillBase,
                      width: '100%',
                      padding: '3px 10px 6px',
                      borderRadius: '8px',
                      background: '#fef3c7',
                      border: '1px solid #fcd34d',
                      fontSize: '11px',
                      fontWeight: 900,
                      color: '#92400e',
                      boxSizing: 'border-box',
                    }}
                  >
                    1. ภาพถ่ายหลักฐานตอนรับเคสซ่อม
                  </div>
                  <div
                    style={{
                      flex: 1,
                      minHeight: '230px',
                      borderRadius: '9px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      padding: '4px',
                    }}
                  >
                    {acceptPhotoUrl ? (
                      <img
                        src={acceptPhotoUrl}
                        alt="ภาพถ่ายตอนรับเคส"
                        style={{
                          maxWidth: '100%',
                          maxHeight: '226px',
                          objectFit: 'contain',
                          borderRadius: '6px',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>
                        - ยังไม่มีภาพถ่ายตอนรับเคส -
                      </div>
                    )}
                  </div>
                </div>

                {/* Photo 2: Return / Complete */}
                <div
                  style={{
                    boxSizing: 'border-box',
                    padding: '8px',
                    borderRadius: '12px',
                    background: '#f7fefa',
                    border: '2px solid #10b981',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div
                    style={{
                      ...centeredPillBase,
                      width: '100%',
                      padding: '3px 10px 6px',
                      borderRadius: '8px',
                      background: '#d1fae5',
                      border: '1px solid #6ee7b7',
                      fontSize: '11px',
                      fontWeight: 900,
                      color: '#065f46',
                      boxSizing: 'border-box',
                    }}
                  >
                    2. ภาพถ่ายหลักฐานตอนส่งคืนจบงาน
                  </div>
                  <div
                    style={{
                      flex: 1,
                      minHeight: '230px',
                      borderRadius: '9px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      padding: '4px',
                    }}
                  >
                    {completePhotoUrl ? (
                      <img
                        src={completePhotoUrl}
                        alt="ภาพถ่ายตอนส่งคืนจบงาน"
                        style={{
                          maxWidth: '100%',
                          maxHeight: '226px',
                          objectFit: 'contain',
                          borderRadius: '6px',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8' }}>
                        - ยังไม่มีภาพถ่ายตอนส่งคืนจบงาน -
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Formal Thai Government Dual-Signature Verification */}
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  color: '#0b2545',
                  marginBottom: '5px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '2px', background: '#10b981' }} />
                ข้อ 3. การรับรองและลงนามผู้รับผิดชอบ (หลักฐานทางราชการ)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: '#ffffff',
                    border: '1.5px solid #94a3b8',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '10.5px', fontWeight: 900, color: '#1e3a8a', marginBottom: '26px' }}>
                    ลงชื่อผู้แจ้งซ่อม / ผู้ตรวจรับครุภัณฑ์ (โรงพยาบาลนครพิงค์)
                  </div>
                  <div style={{ borderBottom: '1px dashed #64748b', width: '82%', margin: '0 auto 5px' }} />
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>
                    ({sigReporterName || '................................................................'})
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
                    ตำแหน่ง ....................................................... • วันที่ {cleanDisplay(job.reportedDate, '......../......../........')}
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: '#ffffff',
                    border: '1.5px solid #94a3b8',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '10.5px', fontWeight: 900, color: '#065f46', marginBottom: '26px' }}>
                    ลงชื่อช่างผู้ซ่อม / ผู้ส่งมอบงาน (บริษัทคู่ค้าผู้รับผิดชอบ)
                  </div>
                  <div style={{ borderBottom: '1px dashed #64748b', width: '82%', margin: '0 auto 5px' }} />
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>
                    ({sigPartnerName || '................................................................'})
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
                    {companyDisplay !== '-' ? companyDisplay : 'บริษัทคู่ค้า ..........................................'} • วันที่ {completedDateDisplay !== '-' ? completedDateDisplay : '......../......../........'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Official Government Footer */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            padding: '8px 26px',
            background: '#f1f5f9',
            borderTop: '2px solid #0b2545',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '9.5px',
            fontWeight: 700,
            color: '#334155',
          }}
        >
          <span>
            เอกสารราชการอิเล็กทรอนิกส์ • รหัสอ้างอิง: JOB-{job.jobNumber || job.id} ({job.source.toUpperCase()})
          </span>
          <span>โรงพยาบาลนครพิงค์ จังหวัดเชียงใหม่ • กระทรวงสาธารณสุข</span>
        </div>
      </div>
    );
  }
);

JobEvidencePdfSheet.displayName = 'JobEvidencePdfSheet';

export interface JobEvidencePreviewModalProps extends JobEvidencePdfProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadPdf?: () => void;
  downloadingPdf?: boolean;
}

/**
 * Responsive A4 Official Government Evidence Document Preview Modal.
 */
export function JobEvidencePreviewModal({
  isOpen,
  onClose,
  onDownloadPdf,
  downloadingPdf,
  ...sheetProps
}: JobEvidencePreviewModalProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const containerW = viewportRef.current?.clientWidth || window.innerWidth;
      const next = Math.min(1, Math.max(0.32, (containerW - 24) / 794));
      setScale(next);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="job-evidence-preview-backdrop"
      className="fixed inset-0 z-[2400] flex flex-col bg-slate-950/90 backdrop-blur-md font-['Prompt']"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
      onClick={onClose}
    >
      <style>{`
        @media print {
          body > *:not(#job-evidence-preview-backdrop) {
            display: none !important;
          }
          #job-evidence-preview-backdrop {
            position: static !important;
            background: #ffffff !important;
            padding: 0 !important;
            display: block !important;
          }
          #job-evidence-preview-toolbar {
            display: none !important;
          }
          #job-evidence-preview-scroll {
            overflow: visible !important;
            padding: 0 !important;
            display: block !important;
          }
          #job-evidence-preview-scale-box {
            width: 794px !important;
            height: auto !important;
          }
          #job-evidence-preview-a4 {
            transform: none !important;
            box-shadow: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 0;
          }
        }
      `}</style>

      {/* Top Preview Toolbar */}
      <div
        id="job-evidence-preview-toolbar"
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 bg-gradient-to-r from-[#0a2240] via-[#123868] to-[#0b3d2e] border-b-2 border-amber-400 px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 text-white shadow-lg"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
            <FileText size={16} />
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate">
              Preview เอกสารหลักฐานราชการ • #{sheetProps.job.jobNumber}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-amber-200 truncate">
              ตัวอย่างก่อนพิมพ์ขนาด A4 • โรงพยาบาลนครพิงค์
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-400 hover:brightness-105 text-slate-950 text-xs font-black border border-amber-200 shadow-md cursor-pointer active:scale-[0.98]"
          >
            <Printer size={14} />
            <span>พิมพ์เอกสาร</span>
          </button>
          {onDownloadPdf && (
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black border border-emerald-300/70 shadow-md cursor-pointer disabled:opacity-60 active:scale-[0.98]"
            >
              {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              <span>{downloadingPdf ? 'กำลังสร้าง...' : 'บันทึก PDF'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold border border-white/25 cursor-pointer"
          >
            <X size={15} />
            <span className="hidden sm:inline">ปิด Preview</span>
          </button>
        </div>
      </div>

      {/* Scrollable Scaled A4 Paper Area */}
      <div
        id="job-evidence-preview-scroll"
        ref={viewportRef}
        onClick={(e) => e.stopPropagation()}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 flex justify-center items-start"
      >
        <div
          id="job-evidence-preview-scale-box"
          style={{
            width: `${Math.round(794 * scale)}px`,
            height: `${Math.round(1122 * scale)}px`,
          }}
          className="shrink-0"
        >
          <div
            id="job-evidence-preview-a4"
            style={{
              width: '794px',
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
            className="shadow-[0_24px_60px_rgba(0,0,0,0.75)] rounded-sm overflow-hidden bg-white"
          >
            <JobEvidencePdfSheet {...sheetProps} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
