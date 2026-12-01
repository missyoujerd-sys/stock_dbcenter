import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Search,
  ScanBarcode,
  X,
  CheckCircle2,
  Wrench,
  RefreshCw,
  Settings,
  Eye,
  ExternalLink,
  Calendar,
  Building2,
  Barcode,
  ShieldCheck,
  ShieldX,
  ShieldAlert,
  Lock,
  AlertCircle,
  ArrowRight,
  Clock,
  FileText,
  FileDown,
  Loader2,
  Check,
  Camera,
  ImagePlus,
  Sparkles,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import CompanyEmblem from '../../components/CompanyEmblem';
import { JobEvidencePdfSheet, exportJobEvidencePdf } from '../../components/JobEvidencePdfSheet';
import { PremiumPhotoStudioModal, PhotoLightboxModal } from '../../components/PremiumPhotoStudioModal';
import {
  JobSearchService,
  JobRecord,
  JobFilterMode,
  JobStatusTab,
  JobActionType,
  JobApiConfig,
  DEFAULT_JOB_API_CONFIG,
  matchesJobFilter,
  matchesPartnerCompany,
  getJobBucket,
} from '../../services/jobSearchService';

function playBeep(type: 'success' | 'error' | 'alarm') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'alarm') {
      const pulses = [
        { offset: 0, freq: 880 },
        { offset: 0.16, freq: 587.33 },
        { offset: 0.34, freq: 880 },
        { offset: 0.52, freq: 523.25 },
      ];
      pulses.forEach(({ offset, freq }) => {
        const pulseOsc = ctx.createOscillator();
        const pulseGain = ctx.createGain();
        pulseOsc.connect(pulseGain);
        pulseGain.connect(ctx.destination);
        pulseOsc.type = 'sawtooth';
        pulseOsc.frequency.setValueAtTime(freq, ctx.currentTime + offset);
        pulseGain.gain.setValueAtTime(0.16, ctx.currentTime + offset);
        pulseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.14);
        pulseOsc.start(ctx.currentTime + offset);
        pulseOsc.stop(ctx.currentTime + offset + 0.15);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
      osc.frequency.setValueAtTime(1318.5, ctx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {
    // Ignore audio context restriction
  }
}

export default function JobSearch() {
  const { currentUser, isAdmin_2, partnerCompany } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filterMode: JobFilterMode = 'all';
  const [statusTab, setStatusTab] = useState<JobStatusTab>('all');
  const [onlyMyCompany, setOnlyMyCompany] = useState<boolean>(() => Boolean(partnerCompany && !isAdmin_2));
  const [inputKeyword, setInputKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const [firebaseJobs, setFirebaseJobs] = useState<JobRecord[]>([]);
  const [externalJobs, setExternalJobs] = useState<JobRecord[]>([]);
  const [firebaseConnected, setFirebaseConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiConfig, setApiConfig] = useState<JobApiConfig>(DEFAULT_JOB_API_CONFIG);

  const [lastScannedCode, setLastScannedCode] = useState('');

  // Detail & API config modals
  const [selectedJob, setSelectedJob] = useState<JobRecord | null>(null);
  const [operatorInput, setOperatorInput] = useState('');
  const [operatorError, setOperatorError] = useState(false);
  const operatorInputRef = useRef<HTMLInputElement>(null);
  const [returnerInput, setReturnerInput] = useState('');
  const [returnerError, setReturnerError] = useState(false);
  const returnerInputRef = useRef<HTMLInputElement>(null);
  const [noteInput, setNoteInput] = useState('');
  const [noteError, setNoteError] = useState(false);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const [acceptPhotoInput, setAcceptPhotoInput] = useState('');
  const [acceptPhotoFilter, setAcceptPhotoFilter] = useState('');
  const [acceptPhotoError, setAcceptPhotoError] = useState(false);
  const acceptPhotoBoxRef = useRef<HTMLDivElement>(null);
  const acceptFileInputRef = useRef<HTMLInputElement>(null);
  const [completePhotoInput, setCompletePhotoInput] = useState('');
  const [completePhotoFilter, setCompletePhotoFilter] = useState('');
  const [completePhotoError, setCompletePhotoError] = useState(false);
  const completePhotoBoxRef = useRef<HTMLDivElement>(null);
  const completeFileInputRef = useRef<HTMLInputElement>(null);
  const [photoStudioState, setPhotoStudioState] = useState<{
    target: 'accept' | 'complete';
    initialMode: 'camera' | 'edit';
    initialImage?: string;
  } | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    target: 'accept' | 'complete';
    imageUrl: string;
    title: string;
    filterLabel?: string;
  } | null>(null);
  const [actionBanner, setActionBanner] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showApiModal, setShowApiModal] = useState(false);
  const [draftApiConfig, setDraftApiConfig] = useState<JobApiConfig>(DEFAULT_JOB_API_CONFIG);
  const [savingApi, setSavingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [updatingStage, setUpdatingStage] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const pdfSheetRef = useRef<HTMLDivElement>(null);
  const [securityLockAlert, setSecurityLockAlert] = useState<{
    seq: number;
    jobNumber: string;
    equipmentName: string;
    completedAt?: string;
    completedBy?: string;
  } | null>(null);

  const isJobCompletedLocked = useCallback(
    (job: JobRecord | null | undefined) =>
      Boolean(job && !isAdmin_2 && (getJobBucket(job) === 'completed' || job.stage === 'complete')),
    [isAdmin_2]
  );

  const triggerSecurityLockAlert = useCallback((job: JobRecord) => {
    playBeep('alarm');
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([240, 80, 240, 80, 360]);
      } catch {
        // Ignore vibrate restrictions
      }
    }
    setSecurityLockAlert((prev) => ({
      seq: (prev?.seq || 0) + 1,
      jobNumber: job.jobNumber || job.id,
      equipmentName: job.equipmentModel || 'อุปกรณ์ส่งซ่อม',
      completedAt: job.returnDate || job.partnerActivity?.completedAt || '',
      completedBy: job.returnerName || job.partnerActivity?.completedBy || '',
    }));
  }, []);

  const handleExportEvidencePdf = useCallback(async () => {
    if (!selectedJob || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportJobEvidencePdf(pdfSheetRef.current, selectedJob);
      playBeep('success');
      setActionBanner({
        ok: true,
        msg: `ดาวน์โหลดเอกสารหลักฐาน PDF งาน #${selectedJob.jobNumber} เรียบร้อยแล้ว`,
      });
    } catch (err: any) {
      playBeep('error');
      setActionBanner({
        ok: false,
        msg: `ไม่สามารถสร้างไฟล์ PDF ได้: ${err?.message || 'Error'}`,
      });
    } finally {
      setExportingPdf(false);
    }
  }, [selectedJob, exportingPdf]);

  const handleQuickGalleryFile = useCallback(
    (target: 'accept' | 'complete', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (isJobCompletedLocked(selectedJob)) {
        if (selectedJob) triggerSecurityLockAlert(selectedJob);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotoStudioState({
            target,
            initialMode: 'edit',
            initialImage: reader.result,
          });
        }
      };
      reader.readAsDataURL(file);
    },
    [isJobCompletedLocked, selectedJob, triggerSecurityLockAlert]
  );

  const allJobs = useMemo(() => {
    const merged: JobRecord[] = [];
    if (apiConfig.mode === 'firebase' || apiConfig.mode === 'hybrid') {
      merged.push(...firebaseJobs);
    }
    if ((apiConfig.mode === 'api' || apiConfig.mode === 'hybrid') && apiConfig.apiUrl.trim()) {
      merged.push(...externalJobs);
    }
    return merged.sort((a, b) => {
      const ta = new Date(a.updatedAt || a.createdAt || a.receivedDate || a.reportedDate || 0).getTime();
      const tb = new Date(b.updatedAt || b.createdAt || b.receivedDate || b.reportedDate || 0).getTime();
      return tb - ta;
    });
  }, [apiConfig.mode, apiConfig.apiUrl, firebaseJobs, externalJobs]);

  const loadJobs = useCallback(async (cfg?: JobApiConfig, queryText = '', mode: JobFilterMode = 'all') => {
    setLoading(true);
    try {
      const activeCfg = cfg || (await JobSearchService.getApiConfig());
      setApiConfig(activeCfg);
      setDraftApiConfig(activeCfg);

      if ((activeCfg.mode === 'api' || activeCfg.mode === 'hybrid') && activeCfg.apiUrl?.trim()) {
        try {
          const ext = await JobSearchService.fetchExternalJobs(activeCfg, queryText, mode);
          setExternalJobs(ext);
          setApiError(null);
        } catch (err: any) {
          setApiError(err?.message || 'เชื่อมต่อ API ภายนอกไม่สำเร็จ');
        }
      } else {
        setExternalJobs([]);
        setApiError(null);
      }

      if (activeCfg.mode === 'api') {
        setLoading(false);
      }
      return [];
    } catch (err: any) {
      setApiError(err?.message || 'ไม่สามารถโหลดข้อมูลได้');
      setLoading(false);
      return [];
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  // Live Firebase Realtime subscription for both partner_repair_cases (from Local) and repairs
  useEffect(() => {
    const unsub = JobSearchService.subscribeFirebaseJobs(
      (jobs) => {
        setFirebaseJobs(jobs);
        setFirebaseConnected(true);
        setLoading(false);
      },
      (err) => {
        setFirebaseConnected(false);
        setApiError(err?.message || 'เชื่อมต่อ Firebase Realtime ไม่สำเร็จ');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Keep selectedJob synced live when Firebase updates
  useEffect(() => {
    if (!selectedJob) return;
    const fresh = allJobs.find((j) => j.id === selectedJob.id && j.source === selectedJob.source);
    if (fresh && fresh !== selectedJob) {
      setSelectedJob(fresh);
    }
  }, [allJobs, selectedJob]);

  // Pre-fill operator name & note whenever a job modal opens
  const openJobDetail = useCallback((job: JobRecord, focusField?: 'operator' | 'returner') => {
    const lockedCompleted = isJobCompletedLocked(job);
    setSelectedJob(job);
    setActionBanner(null);
    setOperatorError(false);
    setReturnerError(false);
    setNoteError(false);
    setAcceptPhotoError(false);
    setCompletePhotoError(false);
    setPhotoStudioState(null);
    setLightboxState(null);
    setSecurityLockAlert(null);

    const existingAcceptPhoto = (job.acceptedPhoto || job.partnerActivity?.acceptedPhoto || '').trim();
    const existingAcceptFilter = (job.partnerActivity?.acceptedPhotoFilter || '').trim();
    setAcceptPhotoInput(existingAcceptPhoto);
    setAcceptPhotoFilter(existingAcceptFilter || (existingAcceptPhoto ? 'หลักฐานรับเคส' : ''));

    const existingCompletePhoto = (job.completedPhoto || job.partnerActivity?.completedPhoto || '').trim();
    const existingCompleteFilter = (job.partnerActivity?.completedPhotoFilter || '').trim();
    setCompletePhotoInput(existingCompletePhoto);
    setCompletePhotoFilter(existingCompleteFilter || (existingCompletePhoto ? 'หลักฐานจบงาน' : ''));

    const isCompanyPlaceholder = (val?: string) => {
      const clean = (val || '').trim();
      return (
        !clean ||
        clean === '-' ||
        clean === partnerCompany?.name ||
        clean === job.companyName ||
        clean === 'Partner' ||
        clean === currentUser?.email?.split('@')[0]
      );
    };

    const existingTech = (job.partnerActivity?.acceptedBy || job.assignedTech || '').trim();
    setOperatorInput(isCompanyPlaceholder(existingTech) ? '' : existingTech);

    const existingReturner = (job.partnerActivity?.completedBy || job.returnerName || '').trim();
    setReturnerInput(
      (getJobBucket(job) === 'completed' || job.stage === 'complete') && !isCompanyPlaceholder(existingReturner)
        ? existingReturner
        : ''
    );
    setNoteInput(job.solution || job.partnerActivity?.lastNote || job.statusDetail || '');

    if (lockedCompleted) {
      triggerSecurityLockAlert(job);
      return;
    }

    if (focusField === 'operator') {
      setTimeout(() => {
        operatorInputRef.current?.focus();
        operatorInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } else if (focusField === 'returner') {
      setTimeout(() => {
        returnerInputRef.current?.focus();
        returnerInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }, [partnerCompany, currentUser, isJobCompletedLocked, triggerSecurityLockAlert]);

  useEffect(() => {
    if (!showApiModal && !selectedJob) {
      searchInputRef.current?.focus();
    }
  }, [showApiModal, selectedJob]);

  const companyScopedJobs = useMemo(() => {
    if (!onlyMyCompany || !partnerCompany || isAdmin_2) return allJobs;
    return allJobs.filter((job) => matchesPartnerCompany(job, partnerCompany));
  }, [allJobs, onlyMyCompany, partnerCompany, isAdmin_2]);

  const bucketCounts = useMemo(() => {
    let waiting = 0;
    let inProgress = 0;
    let completed = 0;
    for (const j of companyScopedJobs) {
      const b = getJobBucket(j);
      if (b === 'waiting') waiting += 1;
      else if (b === 'in_progress') inProgress += 1;
      else completed += 1;
    }
    return {
      all: companyScopedJobs.length,
      waiting,
      in_progress: inProgress,
      completed,
    };
  }, [companyScopedJobs]);

  const filteredJobs = useMemo(() => {
    const term = appliedKeyword.trim().replace(/^#/, '').toLowerCase();
    const list = companyScopedJobs.filter((job) => {
      if (statusTab !== 'all' && getJobBucket(job) !== statusTab) return false;
      return matchesJobFilter(job, appliedKeyword, filterMode);
    });
    if (!term) return list;
    return [...list].sort((a, b) => {
      const aJob = a.jobNumber.toLowerCase();
      const bJob = b.jobNumber.toLowerCase();
      const aScore = aJob === term ? 3 : aJob.startsWith(term) ? 2 : aJob.includes(term) ? 1 : 0;
      const bScore = bJob === term ? 3 : bJob.startsWith(term) ? 2 : bJob.includes(term) ? 1 : 0;
      return bScore - aScore;
    });
  }, [companyScopedJobs, statusTab, appliedKeyword, filterMode]);

  const exactMatchJob = useMemo(() => {
    const term = appliedKeyword.trim().toLowerCase();
    if (!term) return null;
    return (
      filteredJobs.find(
        (j) =>
          j.jobNumber.toLowerCase() === term ||
          j.id.toLowerCase() === term ||
          j.serialNumber.toLowerCase() === term ||
          j.assetNumber.toLowerCase() === term
      ) || (filteredJobs.length === 1 ? filteredJobs[0] : null)
    );
  }, [filteredJobs, appliedKeyword]);

  const executeSearch = async (rawTerm?: string, overrideMode?: JobFilterMode) => {
    const keyword = (rawTerm !== undefined ? rawTerm : inputKeyword).trim();
    const targetMode = overrideMode || filterMode;
    setAppliedKeyword(keyword);
    setHasSearched(true);
    if (keyword) {
      setLastScannedCode(keyword);
    }

    if ((apiConfig.mode === 'api' || apiConfig.mode === 'hybrid') && apiConfig.apiUrl.trim()) {
      await loadJobs(apiConfig, keyword, targetMode);
    }

    const matched = companyScopedJobs.filter((job) =>
      matchesJobFilter(job, keyword, targetMode)
    );

    if (keyword) {
      playBeep(matched.length > 0 ? 'success' : 'error');
    }

    setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 40);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch();
  };

  const handleClearSearch = () => {
    setInputKeyword('');
    setAppliedKeyword('');
    setHasSearched(false);
    setLastScannedCode('');
    searchInputRef.current?.focus();
  };

  const handleTestApi = async () => {
    if (!draftApiConfig.apiUrl.trim()) {
      setApiTestResult({ ok: false, msg: 'กรุณาระบุ API Endpoint URL ก่อนทดสอบ' });
      return;
    }
    setApiTestResult(null);
    try {
      const items = await JobSearchService.fetchExternalJobs(draftApiConfig, inputKeyword, filterMode);
      setApiTestResult({ ok: true, msg: `เชื่อมต่อสำเร็จ! พบข้อมูลจาก API จำนวน ${items.length} รายการ` });
    } catch (err: any) {
      setApiTestResult({ ok: false, msg: `เชื่อมต่อไม่สำเร็จ: ${err?.message || 'Unknown error'}` });
    }
  };

  const handleSaveApiConfig = async () => {
    setSavingApi(true);
    try {
      await JobSearchService.saveApiConfig(draftApiConfig);
      setApiConfig(draftApiConfig);
      setShowApiModal(false);
      await loadJobs(draftApiConfig, appliedKeyword, filterMode);
    } catch (err: any) {
      setApiTestResult({ ok: false, msg: `บันทึกไม่สำเร็จ: ${err?.message || 'Error'}` });
    } finally {
      setSavingApi(false);
    }
  };

  const handleJobAction = async (
    job: JobRecord,
    action: JobActionType,
    customOperator?: string,
    customNote?: string,
    customReturner?: string
  ) => {
    if (!currentUser || job.source !== 'firebase') return;

    if (isJobCompletedLocked(job)) {
      triggerSecurityLockAlert(job);
      setActionBanner({
        ok: false,
        msg: 'ไม่สามารถแก้ไขข้อมูลได้เนื่องจากข้อมูลถูกจัดเก็บไว้ในฐานข้อมูลโรงพยาบาลกรุณาติดต่อผู้ดูแล (สิทธิ์ Admin เท่านั้น)',
      });
      return;
    }

    const finalOperator = (customOperator ?? operatorInput).trim();
    const finalReturner = (customReturner ?? returnerInput).trim();
    const finalNote = (customNote ?? noteInput).trim();
    const finalAcceptPhoto = (acceptPhotoInput || job.acceptedPhoto || job.partnerActivity?.acceptedPhoto || '').trim();
    const finalCompletePhoto = (completePhotoInput || job.completedPhoto || job.partnerActivity?.completedPhoto || '').trim();

    if (action === 'accept') {
      const missingOperator = !finalOperator;
      const missingAcceptPhoto = !finalAcceptPhoto;
      if (missingOperator || missingAcceptPhoto) {
        playBeep('error');
        setOperatorError(missingOperator);
        setAcceptPhotoError(missingAcceptPhoto);
        setReturnerError(false);
        setNoteError(false);
        setCompletePhotoError(false);
        const missingList = [
          missingOperator ? '"ชื่อผู้รับเคส / ช่างผู้ดำเนินการ *"' : '',
          missingAcceptPhoto ? '"รูปถ่ายตอนรับเคส *"' : '',
        ]
          .filter(Boolean)
          .join(' และ ');
        setActionBanner({
          ok: false,
          msg: `กรุณาระบุ / แนบ ${missingList} ก่อนกดรับเคสซ่อม`,
        });
        setTimeout(() => {
          if (missingOperator) {
            operatorInputRef.current?.focus();
            operatorInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            acceptPhotoBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 30);
        return;
      }
    }

    if (action === 'complete') {
      const missingReturner = !finalReturner;
      const missingNote = !finalNote;
      const missingCompletePhoto = !finalCompletePhoto;
      if (missingReturner || missingNote || missingCompletePhoto) {
        playBeep('error');
        setOperatorError(false);
        setAcceptPhotoError(false);
        setReturnerError(missingReturner);
        setNoteError(missingNote);
        setCompletePhotoError(missingCompletePhoto);
        const missingList = [
          missingReturner ? '"ชื่อผู้ส่งคืนจบงาน *"' : '',
          missingNote ? '"รายละเอียดอาการเสีย / การซ่อม *"' : '',
          missingCompletePhoto ? '"รูปถ่ายตอนส่งคืนจบงาน *"' : '',
        ]
          .filter(Boolean)
          .join(', ');
        setActionBanner({
          ok: false,
          msg: `กรุณาระบุ / แนบ ${missingList} ก่อนกดซ่อมเสร็จ / ส่งเครื่องจบงาน`,
        });
        setTimeout(() => {
          if (missingReturner) {
            returnerInputRef.current?.focus();
            returnerInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (missingNote) {
            noteInputRef.current?.focus();
            noteInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            completePhotoBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 30);
        return;
      }
    }

    setOperatorError(false);
    setReturnerError(false);
    setNoteError(false);
    setAcceptPhotoError(false);
    setCompletePhotoError(false);
    setUpdatingStage(true);
    setActionBanner(null);
    try {
      const operator =
        finalOperator ||
        finalReturner ||
        partnerCompany?.name ||
        currentUser?.displayName ||
        currentUser?.email?.split('@')[0] ||
        'Partner';
      await JobSearchService.updateFirebaseJobAction(job, action, {
        operatorName: operator,
        returnerName: finalReturner,
        companyName: partnerCompany?.name || job.companyName || '',
        note: finalNote,
        acceptPhoto: finalAcceptPhoto,
        acceptPhotoFilter: acceptPhotoFilter || 'ต้นฉบับ',
        completePhoto: finalCompletePhoto,
        completePhotoFilter: completePhotoFilter || 'ต้นฉบับ',
      });
      playBeep('success');
      const actionLabelMap: Record<JobActionType, string> = {
        accept: 'รับเคสซ่อมเรียบร้อยแล้ว (กำลังซิงค์กลับ Local)',
        waiting_parts: 'อัปเดตสถานะเป็น "รออะไหล่" แล้ว',
        complete: 'บันทึกซ่อมเสร็จ / ส่งเครื่องจบงานเรียบร้อยแล้ว (ข้อมูลถูกจัดเก็บและล็อกสิทธิ์ Admin เท่านั้น)',
        unrepairable: 'บันทึกสถานะ "ไม่สามารถซ่อมได้" เรียบร้อยแล้ว',
        reopen: 'เปิดเคสกลับมาซ่อมอีกครั้งแล้ว',
      };
      setSelectedJob((prev) => {
        if (!prev || prev.id !== job.id) return prev;
        const baseNext: JobRecord = {
          ...prev,
          acceptedPhoto: finalAcceptPhoto || prev.acceptedPhoto,
          completedPhoto: finalCompletePhoto || prev.completedPhoto,
        };
        if (action === 'complete' || action === 'unrepairable') {
          return {
            ...baseNext,
            stage: 'complete',
            stageLabel: 'ส่งเครื่องจบงาน',
            status: action === 'complete' ? 'ซ่อมเสร็จสมบูรณ์' : 'ไม่สามารถซ่อมได้',
            returnerName: finalReturner || prev.returnerName,
            solution: finalNote || prev.solution,
          };
        }
        return baseNext;
      });
      setActionBanner({ ok: true, msg: actionLabelMap[action] });
    } catch (err: any) {
      playBeep('error');
      setActionBanner({ ok: false, msg: `อัปเดตสถานะไม่สำเร็จ: ${err?.message || 'Error'}` });
    } finally {
      setUpdatingStage(false);
    }
  };

  const isSelectedJobLocked = isJobCompletedLocked(selectedJob);

  return (
    <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6 pb-6 sm:pb-8 font-['Prompt'] relative">
      {/* Dimensional Government Ambient Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute top-[10%] left-[20%] w-[420px] h-[420px] rounded-full bg-blue-400/12 dark:bg-blue-500/10 blur-[110px]" />
        <div className="absolute bottom-[5%] right-[12%] w-[380px] h-[380px] rounded-full bg-emerald-400/12 dark:bg-emerald-500/10 blur-[110px]" />
      </div>

      {/* Section 2: Official Thai Government 3D Dimensional Search Card */}
      <div className="relative z-10 rounded-[22px] sm:rounded-[30px] p-[1.5px] bg-gradient-to-br from-amber-300/60 via-blue-300/50 to-emerald-400/60 dark:from-amber-400/35 dark:via-blue-500/35 dark:to-emerald-500/35 shadow-[0_28px_70px_-15px_rgba(11,37,69,0.24)] dark:shadow-[0_28px_70px_-15px_rgba(0,0,0,0.75)]">
        <div className="rounded-[21px] sm:rounded-[29px] overflow-hidden bg-gradient-to-b from-white via-[#f9fbff] to-[#f2f7f5] dark:from-[#0e1729] dark:via-[#111c33] dark:to-[#0c1a1e] relative">

          {/* Official Government Header Bar (Royal Navy + Ministry Emerald + Gold Rim) */}
          <div className="relative bg-gradient-to-r from-[#0a2240] via-[#123868] to-[#0b3d2e] px-4 py-3.5 sm:px-7 sm:py-5 border-b-[3px] border-amber-400 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4 overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(251,191,36,0.16),transparent_55%)] pointer-events-none" />

            <div className="relative z-10 flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              {/* Official Ministry + Hospital Seal */}
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-white p-1 shadow-[0_8px_24px_rgba(0,0,0,0.32)] border-2 border-amber-300/85 shrink-0 flex items-center justify-center">
                <img
                  src="/โลโก้ ร.พ.png"
                  alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 sm:gap-2 text-xl sm:text-[26px] font-black tracking-wide leading-tight">
                    <Search
                      size={20}
                      className="text-yellow-300 shrink-0"
                      style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.65)) drop-shadow(0 0 10px rgba(250,204,21,0.45))' }}
                    />
                    <span
                      className="bg-gradient-to-b from-[#fef9c3] via-[#facc15] to-[#d97706] bg-clip-text text-transparent"
                      style={{ filter: 'drop-shadow(0 2px 0 rgba(120,53,15,0.9)) drop-shadow(0 5px 12px rgba(0,0,0,0.5))' }}
                    >
                      ค้นหา Jop
                    </span>
                  </span>
                  <span className="px-2 py-0.5 sm:px-2.5 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-amber-400/20 text-amber-200 border border-amber-300/45 shadow-xs whitespace-nowrap">
                    งานราชการ • คู่ค้า
                  </span>
                </div>
                <p className="text-[11px] sm:text-[13.5px] font-bold text-amber-200/95 mt-0.5 sm:mt-1 mb-0 tracking-wide drop-shadow-xs leading-snug">
                  ระบบสืบค้นและตรวจสอบงานซ่อมบริษัทคู่ค้า • โรงพยาบาลนครพิงค์
                </p>
              </div>
            </div>

            {/* Right-Aligned Partner Company Badge + Live Sync & Controls */}
            <div className="relative z-10 w-full lg:w-auto flex flex-col sm:flex-row lg:items-center gap-2 sm:gap-2.5 shrink-0 lg:ml-auto">
              {partnerCompany && (
                <div
                  style={{
                    background: partnerCompany.gradient,
                    boxShadow: `0 12px 26px -8px ${partnerCompany.shadow || 'rgba(0,0,0,0.45)'}`,
                  }}
                  className="w-full sm:w-auto flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border border-amber-300/65 text-white shrink-0"
                >
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl overflow-hidden shadow-md border-2 border-white/90 shrink-0 flex items-center justify-center p-0">
                    <CompanyEmblem company={partnerCompany} />
                  </div>
                  <div className="flex flex-col leading-tight pr-1 min-w-0">
                    <span className="text-[10px] font-extrabold text-white/90 uppercase tracking-wider whitespace-nowrap">
                      บริษัทคู่ค้าที่เลือก
                    </span>
                    <span className="text-sm font-black text-white drop-shadow-xs mt-0.5 truncate">
                      {partnerCompany.name}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold border whitespace-nowrap ${
                  firebaseConnected
                    ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/50'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${firebaseConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>{firebaseConnected ? 'เชื่อมต่อฐานข้อมูลสำเร็จ' : 'กำลังเชื่อมต่อฐานข้อมูล...'}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadJobs(apiConfig, appliedKeyword, filterMode)}
                    className="flex items-center justify-center p-2.5 rounded-xl text-xs font-bold bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer border border-white/20 shrink-0"
                    title="รีเฟรชข้อมูล"
                  >
                    <RefreshCw size={16} className={loading ? 'animate-spin text-amber-300' : ''} />
                  </button>

                  {isAdmin_2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setApiTestResult(null);
                        setDraftApiConfig(apiConfig);
                        setShowApiModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-300 to-amber-500 text-slate-950 shadow-md hover:brightness-105 transition-all cursor-pointer border-0 whitespace-nowrap"
                    >
                      <Settings size={14} />
                      <span>ตั้งค่า API</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Card Form Body with Official Watermark & 3D Depth */}
          <form onSubmit={handleFormSubmit} className="relative px-4 py-5 sm:px-10 sm:py-9 overflow-hidden">
            {/* Subtle Official Ministry Crest Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045] dark:opacity-[0.06] select-none">
              <img src="/โลโก้ ร.พ ข้างขวา.png" alt="" className="w-[240px] sm:w-[340px] object-contain" />
            </div>

            <div className="relative z-10 max-w-3xl mx-auto">
              {/* "คำค้นหา:" + Recessed 3D Barcode Input */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <span className="text-sm sm:text-base font-extrabold text-slate-700 dark:text-slate-200 sm:w-24 sm:text-right shrink-0">
                  คำค้นหา:
                </span>

                <div className="relative flex-1 flex items-center">
                  <ScanBarcode
                    size={20}
                    className="absolute left-3.5 sm:left-4 text-[#123868] dark:text-blue-400 pointer-events-none"
                  />
                  <input
                    id="jop-search-input"
                    ref={searchInputRef}
                    type="text"
                    value={inputKeyword}
                    onChange={(e) => setInputKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') handleClearSearch();
                    }}
                    placeholder="ยิงบาร์โค้ด / เลขที่ Jop / เลขครุภัณฑ์..."
                    autoFocus
                    className="w-full pl-11 sm:pl-12 pr-11 sm:pr-12 py-3 sm:py-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white font-semibold text-[16px] sm:text-base shadow-[inset_0_2px_6px_rgba(15,23,42,0.06)] outline-none focus:border-[#123868] dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />

                  {inputKeyword && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="absolute right-2.5 p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer border-0 bg-transparent"
                      title="ล้างคำค้นหา"
                    >
                      <X size={17} />
                    </button>
                  )}
                </div>
              </div>

              {/* Row 3: Action Button ("ค้นหา") */}
              <div className="flex items-center justify-center mt-4 sm:mt-7">
                <button
                  type="submit"
                  className="w-full sm:w-auto flex items-center justify-center gap-2.5 sm:min-w-[200px] px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#0b2545] via-[#134074] to-[#0b3d2e] hover:brightness-110 text-white font-extrabold text-base shadow-[0_10px_25px_-5px_rgba(11,37,69,0.45)] border border-amber-300/40 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Search size={19} className="text-amber-300" />
                  ค้นหา
                </button>
              </div>
            </div>
          </form>

          {/* Official Government Footer Strip inside Card */}
          <div className="px-6 sm:px-8 py-3.5 bg-gradient-to-r from-slate-50 via-blue-50/40 to-emerald-50/40 dark:from-slate-900/90 dark:via-slate-900 dark:to-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/cnkp-logo-horizontal.png"
                alt="โรงพยาบาลนครพิงค์"
                className="h-7 object-contain opacity-90"
              />
            </div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tracking-wide text-center sm:text-right">
              กระทรวงสาธารณสุข • โรงพยาบาลนครพิงค์ จังหวัดเชียงใหม่
            </div>
          </div>
        </div>
      </div>

      {/* API Error Notice */}
      {apiError && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/50 p-4 flex items-center gap-3 text-amber-800 dark:text-amber-200">
          <AlertCircle size={20} className="shrink-0" />
          <div className="text-sm font-semibold">
            แจ้งเตือนการเชื่อมต่อ API: {apiError}
          </div>
        </div>
      )}

      {/* Live Firebase Realtime Results & Status Board */}
      <div className="relative z-10 space-y-4">
        {/* Exact Barcode Hit Spotlight Card */}
        {hasSearched && exactMatchJob && (
          <div className="rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-blue-50 dark:from-emerald-950/40 dark:via-slate-900 dark:to-blue-950/30 border-2 border-emerald-400/70 dark:border-emerald-500/40 p-6 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-500 text-white shadow-sm">
                    <ScanBarcode size={14} />
                    พบข้อมูลตรงกับบาร์โค้ด {lastScannedCode ? `"${lastScannedCode}"` : ''}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${
                      exactMatchJob.stage === 'complete'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    {exactMatchJob.stage === 'complete' ? <CheckCircle2 size={14} /> : <Wrench size={14} />}
                    {exactMatchJob.stageLabel} ({exactMatchJob.status})
                  </span>
                </div>

                <div className="text-xl font-black text-slate-900 dark:text-white">
                  #{exactMatchJob.jobNumber} — {exactMatchJob.equipmentModel}
                </div>

                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                  <span><strong>ครุภัณฑ์:</strong> {exactMatchJob.assetNumber}</span>
                  <span><strong>S/N:</strong> <code className="font-mono text-blue-600 dark:text-blue-400">{exactMatchJob.serialNumber}</code></span>
                  <span><strong>บริษัท/ผู้รับซ่อม:</strong> {exactMatchJob.companyName}</span>
                  <span><strong>อาการ:</strong> {exactMatchJob.problemDescription}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openJobDetail(exactMatchJob)}
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition-all cursor-pointer shrink-0 border-0"
              >
                <Eye size={16} />
                จัดการ / ดูรายละเอียด Jop
              </button>
            </div>
          </div>
        )}

        {/* Live Repair Queue Table Focused on Jop Number Lookup & Job Completion */}
        <div className="rounded-[22px] sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <FileText size={18} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="font-extrabold text-slate-800 dark:text-white text-sm sm:text-base">
                  ตารางค้นหาเลขที่ Jop &amp; แจ้งรายละเอียดจบงาน ({filteredJobs.length} รายการ)
                </span>
                {appliedKeyword && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                    เลขที่ Jop / คำค้น: "{appliedKeyword}"
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                {/* Quick Jop Lookup Bar right inside table */}
                <div className="relative flex items-center w-full sm:w-auto">
                  <ScanBarcode size={15} className="absolute left-3 text-indigo-500 pointer-events-none" />
                  <input
                    type="text"
                    value={inputKeyword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInputKeyword(val);
                      setAppliedKeyword(val.trim());
                      setHasSearched(Boolean(val.trim()));
                    }}
                    placeholder="กรองเลขที่ Jop ด่วน..."
                    className="pl-8 pr-7 py-2 sm:py-1.5 w-full sm:w-56 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white text-[16px] sm:text-xs font-bold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                  />
                  {inputKeyword && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="absolute right-2.5 text-slate-400 hover:text-rose-500 cursor-pointer border-0 bg-transparent p-0"
                      title="ล้าง"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {partnerCompany && !isAdmin_2 && (
                  <button
                    type="button"
                    onClick={() => setOnlyMyCompany((v) => !v)}
                    className={`w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all text-center ${
                      onlyMyCompany
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {onlyMyCompany ? `เฉพาะ: ${partnerCompany.name}` : 'แสดงทุกบริษัท'}
                  </button>
                )}
              </div>
            </div>

            {/* KPI Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: 'ทั้งหมด', count: bucketCounts.all, active: 'bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900', idle: 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700' },
                { id: 'waiting', label: 'รอรับเคส', count: bucketCounts.waiting, active: 'bg-amber-500 text-white border-amber-500', idle: 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30' },
                { id: 'in_progress', label: 'กำลังซ่อม / รออะไหล่', count: bucketCounts.in_progress, active: 'bg-blue-600 text-white border-blue-600', idle: 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' },
                { id: 'completed', label: 'ซ่อมเสร็จ / จบงาน', count: bucketCounts.completed, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' },
              ] as const).map((tab) => {
                const isAct = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all ${
                      isAct ? `${tab.active} shadow-sm` : tab.idle
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-black ${
                      isAct ? 'bg-white/25 text-white dark:bg-slate-900/20' : 'bg-white/80 dark:bg-slate-900/50'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-9 h-9 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
              <p className="text-sm font-bold mb-0">กำลังซิงค์ข้อมูลจาก Firebase Realtime...</p>
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 px-4 text-center">
              <ScanBarcode size={44} className="text-slate-300 dark:text-slate-700" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300 mb-0">
                ไม่พบรายการเลขที่ Jop ที่ตรงกับเงื่อนไข
              </p>
              {onlyMyCompany && partnerCompany && allJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyMyCompany(false)}
                  className="mt-2 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold border border-indigo-200 dark:border-indigo-500/30 cursor-pointer"
                >
                  ลองแสดงเคสจากทุกบริษัท ({allJobs.length} รายการ)
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Luxury Edge-to-Edge Cards (< md) */}
              <div className="md:hidden p-3 space-y-3 bg-slate-50/50 dark:bg-slate-950/30">
                {filteredJobs.map((job) => {
                  const bucket = getJobBucket(job);
                  const latestNote = job.solution || job.partnerActivity?.lastNote || job.statusDetail || '';
                  return (
                    <div
                      key={`mob-${job.source}-${job.firebaseNode || 'ext'}-${job.id}`}
                      onClick={() => openJobDetail(job)}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 shadow-sm active:scale-[0.99] transition-transform cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/30 text-sm font-black text-[#0b2545] dark:text-amber-300 font-mono">
                          #{job.jobNumber}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0 ${
                            bucket === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : bucket === 'waiting'
                              ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                          }`}
                        >
                          {bucket === 'completed' ? (
                            <CheckCircle2 size={12} />
                          ) : bucket === 'waiting' ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          ) : (
                            <Wrench size={12} />
                          )}
                          {job.status}
                        </span>
                      </div>

                      <div>
                        <div className="font-black text-slate-900 dark:text-white text-sm leading-snug break-words">
                          {job.equipmentModel}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span className="font-mono text-blue-600 dark:text-blue-400">S/N: {job.serialNumber}</span>
                          {job.assetNumber && job.assetNumber !== '-' && <span>ครุภัณฑ์: {job.assetNumber}</span>}
                          <span>แจ้ง: {job.reportedDate || job.receivedDate || '-'}</span>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70 space-y-1">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <span className="text-rose-600 dark:text-rose-400 font-bold">อาการ:</span> {job.problemDescription}
                        </div>
                        {latestNote && (
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <span className="font-extrabold">ซ่อม/หมายเหตุ:</span> {latestNote}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
                        {currentUser && job.source === 'firebase' && bucket === 'waiting' && (
                          <button
                            type="button"
                            disabled={updatingStage}
                            onClick={() => openJobDetail(job, 'operator')}
                            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs cursor-pointer border-0 shrink-0"
                          >
                            <Wrench size={14} />
                            รับเคส
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openJobDetail(job)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer border-0 shadow-xs transition-all ${
                            isJobCompletedLocked(job)
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-300/90 dark:border-rose-500/40'
                              : bucket === 'completed'
                              ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30'
                              : 'bg-gradient-to-r from-[#0b2545] to-[#0b3d2e] text-white'
                          }`}
                        >
                          {isJobCompletedLocked(job) ? (
                            <Lock size={14} className="text-rose-600 dark:text-rose-400" />
                          ) : (
                            <Eye size={14} className={bucket === 'completed' ? '' : 'text-amber-300'} />
                          )}
                          <span>
                            {isJobCompletedLocked(job)
                              ? 'ดูข้อมูลรายละเอียด (ล็อกจบงานแล้ว)'
                              : bucket === 'completed'
                              ? 'ดู/แก้ไขรายละเอียด'
                              : 'แจ้งรายละเอียด / จบงาน'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-[#0a2240] via-[#123868] to-[#0b3d2e] text-white text-xs uppercase tracking-wider">
                    <th className="px-3.5 py-3.5 font-extrabold whitespace-nowrap">เลขที่ Jop (หลัก)</th>
                    <th className="px-3.5 py-3.5 font-bold whitespace-nowrap">อุปกรณ์ / S/N / ครุภัณฑ์</th>
                    <th className="px-3.5 py-3.5 font-bold whitespace-nowrap">อาการเสีย / รายละเอียดซ่อม</th>
                    <th className="px-3.5 py-3.5 font-bold whitespace-nowrap">สถานะงาน / ผู้รับซ่อม</th>
                    <th className="px-3.5 py-3.5 font-bold whitespace-nowrap text-center">แจ้งรายละเอียด / จบงาน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredJobs.map((job) => {
                    const bucket = getJobBucket(job);
                    const latestNote = job.solution || job.partnerActivity?.lastNote || job.statusDetail || '';
                    return (
                    <tr
                      key={`${job.source}-${job.firebaseNode || 'ext'}-${job.id}`}
                      onClick={() => openJobDetail(job)}
                      className="hover:bg-blue-50/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      {/* Column 1: Prominent Jop Number */}
                      <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/30 text-sm font-black text-[#0b2545] dark:text-amber-300 font-mono tracking-tight shadow-2xs">
                          <span>#{job.jobNumber}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1.5">
                          แจ้ง: {job.reportedDate || job.receivedDate || '-'}
                        </div>
                        {job.firebaseNode === 'partner_repair_cases' && (
                          <div className="text-[10px] font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                            บริษัทผู้ดูแลให้ ร.พ.
                          </div>
                        )}
                      </td>

                      {/* Column 2: Equipment / S/N / Asset */}
                      <td className="px-3.5 py-3.5 align-top">
                        <div className="font-extrabold text-slate-800 dark:text-white text-sm leading-snug">
                          {job.equipmentModel}
                        </div>
                        {job.department && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{job.department}</div>
                        )}
                        <div className="text-[11px] font-mono text-blue-600 dark:text-blue-400 mt-1 break-all">
                          S/N: {job.serialNumber}
                        </div>
                        {job.assetNumber && job.assetNumber !== '-' && (
                          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            ครุภัณฑ์: {job.assetNumber}
                          </div>
                        )}
                      </td>

                      {/* Column 3: Problem + Latest Partner Repair Note */}
                      <td className="px-3.5 py-3.5 align-top max-w-[230px]">
                        <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium line-clamp-2">
                          {job.problemDescription}
                        </div>
                        {latestNote && (
                          <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 line-clamp-2">
                            ซ่อม/หมายเหตุ: {latestNote}
                          </div>
                        )}
                      </td>

                      {/* Column 4: Status Pill + Assignee */}
                      <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border ${
                            bucket === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : bucket === 'waiting'
                              ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                          }`}
                        >
                          {bucket === 'completed' ? (
                            <CheckCircle2 size={13} />
                          ) : bucket === 'waiting' ? (
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                          ) : (
                            <Wrench size={13} />
                          )}
                          {job.status}
                        </span>
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1.5 truncate max-w-[160px]">
                          {job.partnerActivity?.acceptedBy || job.assignedTech || job.companyName}
                        </div>
                      </td>

                      {/* Column 5: Actions to Report Details & Finish Job */}
                      <td className="px-3.5 py-3.5 align-top text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5">
                          {currentUser && job.source === 'firebase' && bucket === 'waiting' && (
                            <button
                              type="button"
                              disabled={updatingStage}
                              onClick={() => openJobDetail(job, 'operator')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs cursor-pointer border-0"
                            >
                              <Wrench size={13} />
                              รับเคส
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openJobDetail(job)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer border-0 shadow-xs transition-all ${
                              isJobCompletedLocked(job)
                                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-300/90 dark:border-rose-500/40 hover:bg-rose-100'
                                : bucket === 'completed'
                                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 hover:bg-blue-100'
                                : 'bg-gradient-to-r from-[#0b2545] to-[#0b3d2e] text-white hover:brightness-110'
                            }`}
                          >
                            {isJobCompletedLocked(job) ? (
                              <Lock size={14} className="text-rose-600 dark:text-rose-400" />
                            ) : (
                              <Eye size={14} className={bucket === 'completed' ? '' : 'text-amber-300'} />
                            )}
                            <span>
                              {isJobCompletedLocked(job)
                                ? 'ดูข้อมูลรายละเอียด (ล็อกจบงานแล้ว)'
                                : bucket === 'completed'
                                ? 'ดู/แก้ไขรายละเอียด'
                                : 'แจ้งรายละเอียด / จบงาน'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Job Detail Modal - Viewport-Pinned Portal & All-Phone Responsive Luxury Layout */}
      {selectedJob && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[2200] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-4"
          style={{
            paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
          }}
          onClick={() => setSelectedJob(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-[22px] sm:rounded-3xl max-w-6xl w-full shadow-2xl border-2 border-amber-300/70 dark:border-slate-700 overflow-hidden max-h-[94dvh] sm:max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header - Mobile-Clean & Razor Sharp */}
            <div className="relative bg-gradient-to-r from-[#0a2240] via-[#123868] to-[#0b3d2e] px-3.5 py-3 sm:px-6 sm:py-4 border-b-[3px] border-amber-400 text-white shrink-0 overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(251,191,36,0.18),transparent_55%)] pointer-events-none" />
              <div className="relative z-10 flex items-start justify-between gap-2.5 sm:gap-4">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-white p-1 border-2 border-amber-300/90 shadow-lg shrink-0 flex items-center justify-center">
                    <img
                      src="/โลโก้ ร.พ.png"
                      alt="ตราโรงพยาบาลนครพิงค์"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
                      <span className="px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-xs sm:text-lg font-black font-mono tracking-wide bg-white text-[#0b2545] border-2 border-amber-300 shadow-[0_4px_14px_rgba(0,0,0,0.35)]">
                        #{selectedJob.jobNumber}
                      </span>
                      <span
                        className={`px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-black shadow-md border border-white/25 ${
                          selectedJob.stage === 'complete'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {selectedJob.stageLabel}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-xl font-black text-white m-0 mt-1.5 tracking-tight drop-shadow-sm leading-snug break-words">
                      {selectedJob.equipmentModel}
                    </h3>
                    <p className="text-[11px] sm:text-sm font-bold text-amber-200 mt-0.5 sm:mt-1 mb-0 drop-shadow-2xs leading-snug">
                      สถานะปัจจุบัน: {selectedJob.status} • แหล่งข้อมูล: {selectedJob.source.toUpperCase()}
                    </p>
                  </div>
                </div>
                <div className="relative z-10 flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={handleExportEvidencePdf}
                    title="Export PDF หลักฐานงานซ่อม"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-400 hover:brightness-105 text-slate-950 text-xs font-black cursor-pointer border border-amber-200 shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    {exportingPdf ? <Loader2 size={15} className="animate-spin shrink-0" /> : <FileDown size={15} className="shrink-0" />}
                    <span className="hidden sm:inline">{exportingPdf ? 'กำลังสร้าง PDF...' : 'Export PDF'}</span>
                    <span className="sm:hidden">PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedJob(null)}
                    className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer border border-white/25 shrink-0"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>

            {/* Body with Fixed Centered Hospital Logo Watermark */}
            <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col bg-gradient-to-b from-white via-[#f9fbff] to-[#f2f7f5] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.1] dark:opacity-[0.08] select-none">
                <img
                  src="/โลโก้ ร.พ.png"
                  alt=""
                  className="w-[260px] sm:w-[440px] object-contain"
                />
              </div>

              <div className="relative z-10 p-3 sm:p-5 overflow-y-auto flex-1 space-y-3 sm:space-y-3.5">
                {/* 3-step Stage Timeline Strip */}
                <div className="rounded-2xl bg-white/90 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200 dark:border-slate-700 px-3 py-2.5 sm:px-4 sm:py-2.5 shadow-xs">
                  {(() => {
                    const bucket = getJobBucket(selectedJob);
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                            <FileText size={14} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">1. แจ้งซ่อมจาก รพ.</div>
                            <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {selectedJob.reportedDate || '-'} {selectedJob.reporterName && selectedJob.reporterName !== '-' ? `• ${selectedJob.reporterName}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-sm shrink-0 ${
                            bucket !== 'waiting'
                              ? 'bg-blue-600 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}>
                            <Wrench size={14} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">2. รับเคส / กำลังซ่อม</div>
                            <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {selectedJob.partnerActivity?.acceptedBy || selectedJob.assignedTech || (bucket === 'waiting' ? 'รอคู่ค้ารับเคส' : 'กำลังดำเนินการ')}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-sm shrink-0 ${
                            bucket === 'completed'
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                          }`}>
                            <CheckCircle2 size={14} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">3. ซ่อมเสร็จ / จบงาน</div>
                            <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {selectedJob.returnDate || (bucket === 'completed' ? 'เสร็จสิ้น' : 'รอดำเนินการ')}
                              {selectedJob.partnerActivity?.completedBy ? ` • ${selectedJob.partnerActivity.completedBy}` : ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* 2-Column Main Content: Left = Equipment Details, Right = Full Action Form */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
                  {/* Left Column: Equipment Specs + Problem + Staff/Dates */}
                  <div className={currentUser && selectedJob.source === 'firebase' ? 'lg:col-span-5 flex flex-col gap-2.5 sm:gap-3' : 'lg:col-span-12 flex flex-col gap-2.5 sm:gap-3'}>
                    <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                      <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white/90 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200/90 dark:border-slate-700 shadow-xs min-w-0">
                        <div className="text-[10px] sm:text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                          <Barcode size={13} className="shrink-0" /> หมายเลขครุภัณฑ์
                        </div>
                        <div className="text-xs sm:text-base font-black text-slate-900 dark:text-white break-words">{selectedJob.assetNumber}</div>
                      </div>

                      <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white/90 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200/90 dark:border-slate-700 shadow-xs min-w-0">
                        <div className="text-[10px] sm:text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                          <ScanBarcode size={13} className="shrink-0" /> Serial (S/N)
                        </div>
                        <div className="text-xs sm:text-base font-mono font-black text-blue-700 dark:text-blue-400 break-all">
                          {selectedJob.serialNumber}
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white/90 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200/90 dark:border-slate-700 shadow-xs min-w-0">
                        <div className="text-[10px] sm:text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                          <Building2 size={13} className="shrink-0" /> บริษัท / ผู้รับซ่อม
                        </div>
                        <div className="text-xs sm:text-base font-black text-slate-900 dark:text-white leading-snug break-words">{selectedJob.companyName}</div>
                      </div>

                      <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white/90 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200/90 dark:border-slate-700 shadow-xs min-w-0">
                        <div className="text-[10px] sm:text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                          {selectedJob.isWarranty ? <ShieldCheck size={13} className="text-emerald-600 shrink-0" /> : <ShieldX size={13} className="text-rose-600 shrink-0" />}
                          การรับประกัน
                        </div>
                        <div className={`text-xs sm:text-base font-black ${selectedJob.isWarranty ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {selectedJob.isWarranty ? 'อยู่ในระยะรับประกัน' : 'พ้นระยะรับประกัน'}
                        </div>
                      </div>
                    </div>

                    {/* Problem Description */}
                    <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-rose-50/92 dark:bg-rose-950/35 backdrop-blur-[2px] border border-rose-200 dark:border-rose-800/50 shadow-xs">
                      <div className="text-[11px] sm:text-xs font-black text-rose-700 dark:text-rose-400 mb-0.5">
                        อาการเสีย / รายละเอียดปัญหา
                      </div>
                      <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
                        {selectedJob.problemDescription}
                      </div>
                    </div>

                    {/* 2 Required Premium Photo Evidence Slots (1 = Accept, 2 = Return/Complete) */}
                    {currentUser && selectedJob.source === 'firebase' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                        {(
                          [
                            {
                              key: 'accept' as const,
                              ref: acceptPhotoBoxRef,
                              fileRef: acceptFileInputRef,
                              title: 'รูปถ่ายตอนรับเคส',
                              badgeText: '1. รับเคส',
                              photo: acceptPhotoInput,
                              filterLabel: acceptPhotoFilter,
                              hasError: acceptPhotoError,
                              onClear: () => {
                                setAcceptPhotoInput('');
                                setAcceptPhotoFilter('');
                              },
                              borderIdle:
                                'border-amber-300/90 dark:border-amber-600/60 bg-gradient-to-br from-amber-50/95 via-white to-orange-50/85 dark:from-amber-950/45 dark:via-slate-900/90 dark:to-orange-950/30',
                              iconBg: 'bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950',
                              titleColor: 'text-amber-950 dark:text-amber-200',
                              pillColor: 'bg-amber-500 text-slate-950 border-amber-300',
                              btnCamCls: 'from-amber-400 to-orange-500 text-slate-950 border-amber-200',
                            },
                            {
                              key: 'complete' as const,
                              ref: completePhotoBoxRef,
                              fileRef: completeFileInputRef,
                              title: 'รูปถ่ายตอนส่งคืนจบงาน',
                              badgeText: '2. ส่งคืนจบงาน',
                              photo: completePhotoInput,
                              filterLabel: completePhotoFilter,
                              hasError: completePhotoError,
                              onClear: () => {
                                setCompletePhotoInput('');
                                setCompletePhotoFilter('');
                              },
                              borderIdle:
                                'border-emerald-300/90 dark:border-emerald-600/60 bg-gradient-to-br from-emerald-50/95 via-white to-teal-50/85 dark:from-emerald-950/45 dark:via-slate-900/90 dark:to-teal-950/30',
                              iconBg: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white',
                              titleColor: 'text-emerald-950 dark:text-emerald-200',
                              pillColor: 'bg-emerald-600 text-white border-emerald-400',
                              btnCamCls: 'from-[#0b3d2e] to-emerald-600 text-white border-emerald-300/70',
                            },
                          ] as const
                        ).map((slot) => (
                          <div
                            key={slot.key}
                            ref={slot.ref}
                            className={`p-2.5 sm:p-3 rounded-2xl border-2 shadow-xs flex flex-col justify-between gap-2 min-w-0 transition-all ${
                              slot.hasError
                                ? 'border-rose-500 bg-rose-50/90 dark:bg-rose-950/40 ring-2 ring-rose-500/30 animate-pulse'
                                : slot.borderIdle
                            }`}
                          >
                            <input
                              ref={slot.fileRef}
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleQuickGalleryFile(slot.key, e)}
                              className="hidden"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-6 h-6 rounded-lg flex items-center justify-center shadow-xs shrink-0 ${slot.iconBg}`}>
                                  <Camera size={12} />
                                </span>
                                <span className={`text-[11px] sm:text-xs font-black ${slot.titleColor}`}>
                                  {slot.title} <span className="text-rose-600">*</span>
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-black shadow-2xs whitespace-nowrap ${slot.pillColor}`}>
                                * บังคับ *
                              </span>
                            </div>

                            {slot.photo ? (
                              <div className="space-y-1.5">
                                <div
                                  onClick={() =>
                                    setLightboxState({
                                      target: slot.key,
                                      imageUrl: slot.photo,
                                      title: `${slot.title} (#${selectedJob.jobNumber})`,
                                      filterLabel: slot.filterLabel,
                                    })
                                  }
                                  className="group relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-slate-300/80 dark:border-slate-700 bg-slate-950 cursor-pointer shadow-xs"
                                >
                                  <img
                                    src={slot.photo}
                                    alt={slot.title}
                                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                                  {slot.filterLabel && (
                                    <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 border border-amber-300/60 text-[9.5px] font-extrabold text-amber-200">
                                      <Sparkles size={9} className="text-amber-300" />
                                      {slot.filterLabel}
                                    </span>
                                  )}
                                  <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/60 text-white flex items-center justify-center border border-white/25">
                                    <ZoomIn size={12} />
                                  </span>
                                </div>

                                {!isSelectedJobLocked ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPhotoStudioState({
                                          target: slot.key,
                                          initialMode: 'edit',
                                          initialImage: slot.photo,
                                        })
                                      }
                                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 text-amber-200 text-[11px] font-black border border-amber-300/50 cursor-pointer transition-all"
                                    >
                                      <Sparkles size={12} className="text-amber-300" />
                                      <span>ใส่ฟิลเตอร์ / เปลี่ยน</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={slot.onClear}
                                      title="ลบรูปภาพ"
                                      className="p-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300/70 cursor-pointer"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => triggerSecurityLockAlert(selectedJob)}
                                    className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-100/80 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[10.5px] font-black border border-rose-300/70 cursor-not-allowed"
                                  >
                                    <Lock size={11} />
                                    <span>ล็อกภาพถ่ายหลักฐานแล้ว</span>
                                  </button>
                                )}
                              </div>
                            ) : isSelectedJobLocked ? (
                              <button
                                type="button"
                                onClick={() => triggerSecurityLockAlert(selectedJob)}
                                className="h-24 rounded-xl border-2 border-dashed border-rose-300/80 dark:border-rose-700/60 bg-rose-50/60 dark:bg-rose-950/25 flex flex-col items-center justify-center gap-1 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold cursor-not-allowed"
                              >
                                <Lock size={16} />
                                <span>ไม่มีภาพถ่าย • ล็อกข้อมูลแล้ว</span>
                              </button>
                            ) : (
                              <div className="rounded-xl border-2 border-dashed border-slate-300/90 dark:border-slate-700 bg-white/75 dark:bg-slate-900/60 p-2.5 flex flex-col items-center justify-center gap-2 min-h-[104px]">
                                <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 text-center">
                                  ถ่ายภาพสดหรือเลือกรูปพร้อมแต่งฟิลเตอร์
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 w-full">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPhotoStudioState({
                                        target: slot.key,
                                        initialMode: 'camera',
                                      })
                                    }
                                    className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-gradient-to-r text-[11px] font-black border shadow-xs cursor-pointer active:scale-[0.97] transition-all ${slot.btnCamCls}`}
                                  >
                                    <Camera size={13} />
                                    <span>ถ่ายรูป</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => slot.fileRef.current?.click()}
                                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-800 dark:text-slate-100 text-[11px] font-black border border-slate-300 dark:border-slate-600 shadow-2xs cursor-pointer active:scale-[0.97] transition-all"
                                  >
                                    <ImagePlus size={13} className="text-indigo-600 dark:text-indigo-400" />
                                    <span>เลือกรูป</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Staff / Dates (Emphasized Status-Themed Cards) */}
                    {(() => {
                      const bucket = getJobBucket(selectedJob);
                      const returnerThemeMap = {
                        waiting: {
                          cardCls: 'bg-gradient-to-br from-amber-50 via-yellow-50/95 to-orange-50 dark:from-amber-950/60 dark:via-slate-900/95 dark:to-orange-950/45 border-amber-300/95 dark:border-amber-500/60 shadow-[0_12px_26px_-10px_rgba(245,158,11,0.34)]',
                          iconCls: 'bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950',
                          titleCls: 'text-amber-900 dark:text-amber-300',
                          pillCls: 'bg-amber-500 text-slate-950 border-amber-300',
                          pillLabel: 'รอรับเคส',
                          nameCls: 'text-amber-950 dark:text-amber-50',
                          dateBoxCls: 'bg-white/85 dark:bg-amber-950/45 border-amber-200/90 dark:border-amber-700/50 text-amber-900 dark:text-amber-200',
                          fallbackName: 'รอคู่ค้ารับเคส',
                        },
                        in_progress: {
                          cardCls: 'bg-gradient-to-br from-sky-50 via-blue-50/95 to-cyan-50 dark:from-sky-950/65 dark:via-slate-900/95 dark:to-blue-950/50 border-blue-300/95 dark:border-blue-500/60 shadow-[0_12px_26px_-10px_rgba(37,99,235,0.3)]',
                          iconCls: 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white',
                          titleCls: 'text-blue-900 dark:text-blue-300',
                          pillCls: 'bg-blue-600 text-white border-blue-400',
                          pillLabel: 'กำลังดำเนินการ',
                          nameCls: 'text-slate-950 dark:text-white',
                          dateBoxCls: 'bg-white/85 dark:bg-blue-950/45 border-blue-200/90 dark:border-blue-700/50 text-blue-900 dark:text-blue-200',
                          fallbackName: 'กำลังดำเนินการซ่อม',
                        },
                        completed: {
                          cardCls: 'bg-gradient-to-br from-emerald-50 via-teal-50/95 to-green-50 dark:from-emerald-950/70 dark:via-slate-900/95 dark:to-teal-950/55 border-emerald-400/95 dark:border-emerald-500/65 shadow-[0_12px_26px_-10px_rgba(16,185,129,0.36)]',
                          iconCls: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white',
                          titleCls: 'text-emerald-900 dark:text-emerald-300',
                          pillCls: 'bg-emerald-600 text-white border-emerald-400',
                          pillLabel: 'จบงานแล้ว',
                          nameCls: 'text-emerald-950 dark:text-emerald-50',
                          dateBoxCls: 'bg-white/85 dark:bg-emerald-950/50 border-emerald-200/90 dark:border-emerald-700/55 text-emerald-900 dark:text-emerald-200',
                          fallbackName: 'เสร็จสิ้น',
                        },
                      }[bucket];
                      const rawReporter = (selectedJob.reporterName || '').trim();
                      const reporterDisplayName = rawReporter && rawReporter !== '-' ? rawReporter : 'ไม่ได้ระบุชื่อผู้แจ้ง';
                      const rawReturner = (
                        selectedJob.partnerActivity?.completedBy ||
                        selectedJob.returnerName ||
                        selectedJob.staffReceiptName ||
                        ''
                      ).trim();
                      const returnerDisplayName = rawReturner && rawReturner !== '-' ? rawReturner : returnerThemeMap.fallbackName;

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-auto">
                          {/* Card 1: Reporter (Official Indigo Theme) */}
                          <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50 via-blue-50/95 to-sky-50 dark:from-indigo-950/65 dark:via-slate-900/95 dark:to-blue-950/50 backdrop-blur-sm border-2 border-indigo-300/90 dark:border-indigo-500/55 shadow-[0_12px_26px_-10px_rgba(79,70,229,0.28)] flex flex-col justify-between gap-2 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-700 text-white flex items-center justify-center shadow-xs shrink-0">
                                  <Calendar size={12} />
                                </span>
                                <span className="text-[11px] sm:text-xs font-black text-indigo-900 dark:text-indigo-300">
                                  ผู้แจ้งซ่อม
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white border border-indigo-400 text-[10px] font-black shadow-2xs shrink-0 whitespace-nowrap">
                                แจ้งซ่อม รพ.
                              </span>
                            </div>
                            <div className="text-sm sm:text-[15px] font-black text-indigo-950 dark:text-white leading-snug break-words">
                              {reporterDisplayName}
                            </div>
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/85 dark:bg-indigo-950/45 border border-indigo-200/90 dark:border-indigo-700/50 text-[11px] sm:text-xs font-extrabold text-indigo-900 dark:text-indigo-200 w-fit max-w-full">
                              <Calendar size={11} className="shrink-0 opacity-80" />
                              <span>วันที่: {selectedJob.reportedDate || '-'}</span>
                            </div>
                          </div>

                          {/* Card 2: Returner / Completion (Status-Colored Theme) */}
                          <div className={`p-3 sm:p-3.5 rounded-2xl backdrop-blur-sm border-2 flex flex-col justify-between gap-2 min-w-0 transition-colors ${returnerThemeMap.cardCls}`}>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-6 h-6 rounded-lg flex items-center justify-center shadow-xs shrink-0 ${returnerThemeMap.iconCls}`}>
                                  {bucket === 'completed' ? (
                                    <CheckCircle2 size={12} />
                                  ) : bucket === 'in_progress' ? (
                                    <Wrench size={12} />
                                  ) : (
                                    <Clock size={12} />
                                  )}
                                </span>
                                <span className={`text-[11px] sm:text-xs font-black ${returnerThemeMap.titleCls}`}>
                                  ผู้ส่งคืนจบงาน
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-black shadow-2xs shrink-0 whitespace-nowrap ${returnerThemeMap.pillCls}`}>
                                {returnerThemeMap.pillLabel}
                              </span>
                            </div>
                            <div className={`text-sm sm:text-[15px] font-black leading-snug break-words ${returnerThemeMap.nameCls}`}>
                              {returnerDisplayName}
                            </div>
                            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-extrabold w-fit max-w-full ${returnerThemeMap.dateBoxCls}`}>
                              <Clock size={11} className="shrink-0 opacity-80" />
                              <span>วันที่: {selectedJob.returnDate || selectedJob.staffReceiptDate || '-'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Right Column: Full-View Luxury Partner / Admin Action Form */}
                  {currentUser && selectedJob.source === 'firebase' && (
                    <div className="lg:col-span-7 flex">
                      <div
                        className={`w-full rounded-2xl p-[1.5px] bg-gradient-to-br flex ${
                          isSelectedJobLocked
                            ? 'from-rose-600 via-red-600 to-rose-700 shadow-[0_14px_34px_-12px_rgba(220,38,38,0.45)]'
                            : 'from-amber-300/85 via-sky-400/60 to-emerald-400/85 shadow-[0_14px_34px_-12px_rgba(11,37,69,0.28)]'
                        }`}
                      >
                        <div
                          className={`w-full rounded-[15px] backdrop-blur-sm p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-3.5 ${
                            isSelectedJobLocked
                              ? 'bg-gradient-to-b from-rose-50/95 via-white/95 to-red-50/90 dark:from-rose-950/50 dark:via-slate-900/95 dark:to-red-950/40'
                              : 'bg-gradient-to-b from-white/95 via-sky-50/90 to-emerald-50/80 dark:from-slate-900/95 dark:via-slate-900/90 dark:to-emerald-950/35'
                          }`}
                        >
                          <div className="space-y-3 sm:space-y-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-sky-200/70 dark:border-slate-700/80">
                              <div className="text-sm sm:text-base font-black text-[#0b2545] dark:text-sky-200 flex items-center gap-2">
                                <span
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center shadow-xs shrink-0 ${
                                    isSelectedJobLocked
                                      ? 'bg-gradient-to-br from-red-700 to-rose-900 text-amber-300'
                                      : 'bg-gradient-to-br from-[#0b2545] to-[#0b3d2e] text-amber-300'
                                  }`}
                                >
                                  {isSelectedJobLocked ? <Lock size={14} /> : <Wrench size={14} />}
                                </span>
                                <span>บันทึกการรับเคส &amp; แจ้งรายละเอียดจบงาน</span>
                              </div>
                              {isSelectedJobLocked ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white border border-red-300 text-[10px] font-black shadow-xs animate-pulse">
                                  <Lock size={11} className="shrink-0" />
                                  ล็อกข้อมูลถาวร 
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100/85 dark:bg-emerald-500/20 border border-emerald-300/60 text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  ซิงค์กลับระบบ Local ร.พ.ทันที
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="flex items-center flex-wrap gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300 mb-1.5">
                                  <span>ชื่อผู้รับเคส / ช่างผู้ดำเนินการ</span>
                                  <span className="text-rose-600 text-sm font-black">*</span>
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-300/70 text-[10px] font-black">
                                    * บังคับ *
                                  </span>
                                </label>
                                <input
                                  ref={operatorInputRef}
                                  type="text"
                                  value={operatorInput}
                                  readOnly={isSelectedJobLocked}
                                  aria-readonly={isSelectedJobLocked}
                                  onClick={() => {
                                    if (isSelectedJobLocked) triggerSecurityLockAlert(selectedJob);
                                  }}
                                  onFocus={(e) => {
                                    if (isSelectedJobLocked) {
                                      e.currentTarget.blur();
                                      triggerSecurityLockAlert(selectedJob);
                                    }
                                  }}
                                  onChange={(e) => {
                                    if (isSelectedJobLocked) {
                                      triggerSecurityLockAlert(selectedJob);
                                      return;
                                    }
                                    setOperatorInput(e.target.value);
                                    if (operatorError && e.target.value.trim()) {
                                      setOperatorError(false);
                                    }
                                  }}
                                  placeholder="ระบุชื่อช่างผู้รับซ่อม..."
                                  className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-[16px] sm:text-sm font-bold outline-none transition-all shadow-2xs ${
                                    isSelectedJobLocked
                                      ? 'border-rose-300/80 dark:border-rose-700/60 bg-rose-50/70 dark:bg-rose-950/30 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                                      : operatorError
                                      ? 'border-rose-500 bg-rose-50/75 dark:bg-rose-950/35 ring-2 ring-rose-500/25 text-slate-900 dark:text-white'
                                      : 'border-amber-300/85 dark:border-amber-600/60 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="flex items-center flex-wrap gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300 mb-1.5">
                                  <span>ชื่อผู้ส่งคืนจบงาน</span>
                                  <span className="text-rose-600 text-sm font-black">*</span>
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-300/70 text-[10px] font-black">
                                    * บังคับ *
                                  </span>
                                </label>
                                <input
                                  ref={returnerInputRef}
                                  type="text"
                                  value={returnerInput}
                                  readOnly={isSelectedJobLocked}
                                  aria-readonly={isSelectedJobLocked}
                                  onClick={() => {
                                    if (isSelectedJobLocked) triggerSecurityLockAlert(selectedJob);
                                  }}
                                  onFocus={(e) => {
                                    if (isSelectedJobLocked) {
                                      e.currentTarget.blur();
                                      triggerSecurityLockAlert(selectedJob);
                                    }
                                  }}
                                  onChange={(e) => {
                                    if (isSelectedJobLocked) {
                                      triggerSecurityLockAlert(selectedJob);
                                      return;
                                    }
                                    setReturnerInput(e.target.value);
                                    if (returnerError && e.target.value.trim()) {
                                      setReturnerError(false);
                                    }
                                  }}
                                  placeholder="ระบุชื่อ-นามสกุล ผู้ส่งคืนจบงาน..."
                                  className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-[16px] sm:text-sm font-bold outline-none transition-all shadow-2xs ${
                                    isSelectedJobLocked
                                      ? 'border-rose-300/80 dark:border-rose-700/60 bg-rose-50/70 dark:bg-rose-950/30 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                                      : returnerError
                                      ? 'border-rose-500 bg-rose-50/75 dark:bg-rose-950/35 ring-2 ring-rose-500/25 text-slate-900 dark:text-white'
                                      : 'border-emerald-400/85 dark:border-emerald-600/60 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                                  }`}
                                />
                              </div>
                            </div>

                            <div>
                              <label className="flex items-center flex-wrap gap-1.5 text-xs font-extrabold text-[#0b2545] dark:text-sky-200 mb-1.5">
                                <span>รายละเอียดอาการเสีย / การซ่อม / อะไหล่ที่เปลี่ยน / หมายเหตุจบงาน</span>
                                <span className="text-rose-600 text-sm font-black">*</span>
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-300/70 text-[10px] font-black">
                                  บังคับใส่รายละเอียดก่อนส่งเครื่องจบงาน
                                </span>
                              </label>
                              <textarea
                                ref={noteInputRef}
                                rows={3}
                                value={noteInput}
                                readOnly={isSelectedJobLocked}
                                aria-readonly={isSelectedJobLocked}
                                onClick={() => {
                                  if (isSelectedJobLocked) triggerSecurityLockAlert(selectedJob);
                                }}
                                onFocus={(e) => {
                                  if (isSelectedJobLocked) {
                                    e.currentTarget.blur();
                                    triggerSecurityLockAlert(selectedJob);
                                  }
                                }}
                                onChange={(e) => {
                                  if (isSelectedJobLocked) {
                                    triggerSecurityLockAlert(selectedJob);
                                    return;
                                  }
                                  setNoteInput(e.target.value);
                                  if (noteError && e.target.value.trim()) {
                                    setNoteError(false);
                                  }
                                }}
                                placeholder="ระบุอาการเสียที่ตรวจพบ รายละเอียดการซ่อม อะไหล่ที่เปลี่ยน ผลทดสอบ หรือหมายเหตุจบงาน..."
                                className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-[16px] sm:text-sm font-bold outline-none transition-all resize-y shadow-2xs ${
                                  isSelectedJobLocked
                                    ? 'border-rose-300/80 dark:border-rose-700/60 bg-rose-50/70 dark:bg-rose-950/30 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                                    : noteError
                                    ? 'border-rose-500 bg-rose-50/75 dark:bg-rose-950/35 ring-2 ring-rose-500/25 text-slate-900 dark:text-white'
                                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="space-y-2.5 sm:space-y-3">
                            {actionBanner && (
                              <div className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 border shadow-xs ${
                                actionBanner.ok
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-500/20 dark:border-emerald-500/40 dark:text-emerald-200'
                                  : 'bg-rose-50 border-rose-300 text-rose-800 dark:bg-rose-500/20 dark:border-rose-500/40 dark:text-rose-200'
                              }`}>
                                {actionBanner.ok ? <Check size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                                <span>{actionBanner.msg}</span>
                              </div>
                            )}

                            {isSelectedJobLocked ? (
                              <div className="space-y-2.5">
                                <div className="px-3.5 py-3 rounded-xl bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white border border-red-400/75 shadow-md flex items-start gap-2.5">
                                  <ShieldAlert size={18} className="shrink-0 text-amber-300 mt-0.5 animate-pulse" />
                                  <div className="text-xs leading-relaxed">
                                    <div className="font-black text-amber-200 tracking-wide">
                                      ระบบล็อกการแก้ไขข้อมูลหลังจบงานแล้ว (หากต้องการแก้ไขกรุณาติดต่อผู้ดูแลระบบ)
                                    </div>
                                    <div className="font-semibold text-white/95">
                                      ไม่สามารถแก้ไขข้อมูลได้เนื่องจากข้อมูลถูกจัดเก็บไว้ในฐานข้อมูลโรงพยาบาลกรุณาติดต่อผู้ดูแล
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => triggerSecurityLockAlert(selectedJob)}
                                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[48px] rounded-xl text-xs sm:text-sm font-black bg-gradient-to-r from-red-950 via-red-800 to-rose-800 hover:brightness-110 text-white border-2 border-red-400/80 shadow-[0_10px_28px_-6px_rgba(220,38,38,0.65)] active:scale-[0.98] transition-all cursor-not-allowed"
                                >
                                  <Lock size={17} className="text-amber-300 shrink-0" />
                                  <span>ข้อมูลอยู่ในสถานะจบงานแล้ว</span>
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                                <button
                                  type="button"
                                  disabled={updatingStage}
                                  onClick={() => handleJobAction(selectedJob, 'accept')}
                                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-black bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 border border-amber-200 shadow-[0_10px_24px_-6px_rgba(245,158,11,0.55)] active:scale-[0.98] transition-all disabled:opacity-45 cursor-pointer"
                                >
                                  <Wrench size={17} />
                                  <span>รับเคสซ่อม</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingStage}
                                  onClick={() => handleJobAction(selectedJob, 'complete')}
                                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-sm font-black bg-gradient-to-r from-[#0b3d2e] via-emerald-600 to-teal-600 hover:brightness-105 text-white border border-emerald-300/70 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.55)] active:scale-[0.98] transition-all disabled:opacity-45 cursor-pointer"
                                >
                                  <CheckCircle2 size={17} className="text-amber-300" />
                                  <span>ซ่อมเสร็จ / ส่งเครื่องจบงาน</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex flex-wrap items-center gap-2 ml-auto w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={handleExportEvidencePdf}
                      className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0b2545] via-[#123868] to-[#0b3d2e] hover:brightness-110 text-white text-xs sm:text-sm font-black border border-amber-300/75 shadow-[0_8px_20px_-6px_rgba(11,37,69,0.5)] cursor-pointer transition-all disabled:opacity-60 active:scale-[0.98]"
                    >
                      {exportingPdf ? (
                        <Loader2 size={15} className="animate-spin text-amber-300 shrink-0" />
                      ) : (
                        <FileDown size={15} className="text-amber-300 shrink-0" />
                      )}
                      <span>{exportingPdf ? 'กำลังสร้างไฟล์ PDF...' : 'Export PDF หลักฐานงานซ่อม'}</span>
                    </button>
                    {selectedJob.source === 'firebase' && selectedJob.firebaseNode !== 'partner_repair_cases' && (
                      <Link
                        to={`/repair/view/${selectedJob.id}`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold no-underline transition-colors"
                      >
                        <ExternalLink size={15} />
                        เปิดใบแจ้งซ่อม / พิมพ์
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedJob(null)}
                      className="px-5 py-2.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-extrabold hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer border-0"
                    >
                      ปิด
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Off-Screen Official A4 Repair Evidence Sheet for High-Res PDF Export */}
      {selectedJob && typeof document !== 'undefined' && createPortal(
        <div
          data-pdf-offscreen="true"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-12000px',
            top: 0,
            width: '794px',
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <JobEvidencePdfSheet
            ref={pdfSheetRef}
            job={selectedJob}
            operatorOverride={operatorInput}
            returnerOverride={returnerInput}
            noteOverride={noteInput}
            acceptPhotoOverride={acceptPhotoInput}
            completePhotoOverride={completePhotoInput}
            companyFallbackName={partnerCompany?.name}
          />
        </div>,
        document.body
      )}

      {/* Premium Live Camera & Filter Studio Modal */}
      {selectedJob && photoStudioState && (
        <PremiumPhotoStudioModal
          isOpen={Boolean(photoStudioState)}
          initialMode={photoStudioState.initialMode}
          initialImage={photoStudioState.initialImage}
          title={photoStudioState.target === 'accept' ? 'รูปถ่ายตอนรับเคส' : 'รูปถ่ายตอนส่งคืนจบงาน'}
          stageTag={photoStudioState.target === 'accept' ? 'รับเคสซ่อม' : 'ส่งคืนจบงาน'}
          jobNumber={selectedJob.jobNumber}
          accentTone={photoStudioState.target === 'accept' ? 'amber' : 'emerald'}
          onClose={() => setPhotoStudioState(null)}
          onConfirm={({ dataUrl, filterName }) => {
            if (photoStudioState.target === 'accept') {
              setAcceptPhotoInput(dataUrl);
              setAcceptPhotoFilter(filterName);
              setAcceptPhotoError(false);
            } else {
              setCompletePhotoInput(dataUrl);
              setCompletePhotoFilter(filterName);
              setCompletePhotoError(false);
            }
            setPhotoStudioState(null);
            playBeep('success');
          }}
        />
      )}

      {/* Photo Lightbox Preview Modal */}
      {lightboxState && (
        <PhotoLightboxModal
          imageUrl={lightboxState.imageUrl}
          title={lightboxState.title}
          filterLabel={lightboxState.filterLabel}
          readOnly={isSelectedJobLocked}
          onClose={() => setLightboxState(null)}
          onEditFilter={() => {
            const target = lightboxState.target;
            const img = lightboxState.imageUrl;
            setLightboxState(null);
            setPhotoStudioState({
              target,
              initialMode: 'edit',
              initialImage: img,
            });
          }}
        />
      )}

      {/* Terrifying Hospital Security Lockout Alert Modal (Non-Admin Editing Completed Job) */}
      {securityLockAlert && typeof document !== 'undefined' && createPortal(
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[2500] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
          onClick={() => setSecurityLockAlert(null)}
        >
          <style>{`
            @keyframes nkpSecurityShake {
              0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
              12% { transform: translate3d(-10px, 0, 0) rotate(-1.2deg) scale(1.02); }
              24% { transform: translate3d(10px, 0, 0) rotate(1.2deg) scale(1.02); }
              36% { transform: translate3d(-8px, 0, 0) rotate(-0.8deg) scale(1.01); }
              48% { transform: translate3d(8px, 0, 0) rotate(0.8deg) scale(1.01); }
              64% { transform: translate3d(-5px, 0, 0) rotate(-0.4deg); }
              80% { transform: translate3d(4px, 0, 0) rotate(0.4deg); }
            }
            @keyframes nkpSirenGlow {
              0%, 100% { box-shadow: 0 0 36px rgba(220, 38, 38, 0.72), 0 0 80px rgba(153, 27, 27, 0.55); }
              50% { box-shadow: 0 0 60px rgba(239, 68, 68, 0.98), 0 0 120px rgba(220, 38, 38, 0.78); }
            }
          `}</style>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.28),transparent_68%)] animate-pulse"
          />

          <div
            key={securityLockAlert.seq}
            onClick={(e) => e.stopPropagation()}
            style={{
              animation: 'nkpSecurityShake 0.55s cubic-bezier(.36,.07,.19,.97) both, nkpSirenGlow 1.1s ease-in-out infinite',
            }}
            className="relative w-full max-w-md rounded-[28px] overflow-hidden bg-gradient-to-b from-[#21050b] via-[#130306] to-[#080103] border-2 border-red-500/85 text-white max-h-[92dvh] flex flex-col shadow-[0_24px_60px_-12px_rgba(220,38,38,0.65)]"
          >
            {/* Subtle Inner Top Crimson Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-red-600/20 to-transparent"
            />

            {/* Subtle Centered Hospital Logo Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] select-none">
              <img
                src="/โลโก้ ร.พ.png"
                alt=""
                className="w-56 object-contain"
              />
            </div>

            <div className="relative z-10 overflow-y-auto px-5 py-6 sm:p-7 flex flex-col items-center justify-center gap-5 text-center">
              {/* Centered Official Hospital Logo + Flashing Red Security Beacon */}
              <div className="relative mx-auto w-28 h-28 flex items-center justify-center shrink-0">
                <span className="absolute inset-0 rounded-full bg-red-600/40 animate-ping" />
                <span className="absolute inset-2 rounded-full bg-red-500/35 animate-pulse" />
                <div className="relative w-[88px] h-[88px] rounded-2xl bg-white p-2 border-2 border-amber-300/90 shadow-[0_0_34px_rgba(239,68,68,0.85)] flex items-center justify-center">
                  <img
                    src="/โลโก้ ร.พ.png"
                    alt="ตราโรงพยาบาลนครพิงค์"
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute -bottom-2.5 -right-2.5 w-8 h-8 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 text-amber-300 border-2 border-white flex items-center justify-center shadow-lg">
                    <Lock size={15} strokeWidth={2.75} />
                  </span>
                </div>
              </div>

              {/* Compact Luxury Record Info Card */}
              <div className="w-full rounded-2xl bg-gradient-to-b from-white/[0.08] to-white/[0.03] border border-red-400/45 px-4 py-3.5 text-xs space-y-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-red-100 font-bold">
                  <span>
                    เลขที่ Jop:{' '}
                    <strong className="text-white font-mono text-sm tracking-wide">
                      #{securityLockAlert.jobNumber}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600/45 border border-red-400/65 text-[10px] font-black text-red-100 shadow-2xs">
                    <Lock size={10} className="text-amber-300 shrink-0" />
                    สถานะ: จบงาน &amp; ล็อกถาวร
                  </span>
                </div>
                <div className="text-slate-300 font-semibold truncate">
                  อุปกรณ์: <span className="text-white font-bold">{securityLockAlert.equipmentName}</span>
                </div>
                <div className="pt-2 mt-1 border-t border-red-400/25 flex items-center justify-center gap-1.5 text-amber-300 font-extrabold text-xs">
                  <ShieldAlert size={14} className="text-red-400 shrink-0" />
                  <span>เลข Jop นี้ได้จบงานไปแล้วไม่สามารถแก้ไขได้ !</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSecurityLockAlert(null)}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:brightness-110 active:scale-[0.98] text-white border border-red-300/75 shadow-[0_12px_28px_-6px_rgba(220,38,38,0.78)] cursor-pointer transition-all"
              >
                <span className="block text-sm sm:text-base font-black leading-tight">
                  รับทราบและปิดหน้าต่างแจ้งเตือน
                </span>
                <span className="block text-[11px] sm:text-xs font-bold text-amber-200/95 mt-0.5">
                  (ดูข้อมูลรายละเอียดงาน)
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Admin API Settings Modal */}
      {showApiModal && isAdmin_2 && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[2200] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setShowApiModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Settings size={20} className="text-amber-400" />
                <div>
                  <h3 className="text-lg font-black m-0">ตั้งค่าเชื่อมต่อ API ค้นหา Jop</h3>
                  <p className="text-xs text-slate-300 m-0">เชื่อม API ภายนอก หรือใช้งานร่วมกับข้อมูล Firebase</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowApiModal(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer border-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">โหมดการดึงข้อมูล</label>
                <select
                  value={draftApiConfig.mode}
                  onChange={(e) => setDraftApiConfig((p) => ({ ...p, mode: e.target.value as any }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-semibold"
                >
                  <option value="firebase">Firebase (ฐานข้อมูลภายในระบบ)</option>
                  <option value="hybrid">Hybrid (Firebase + External API)</option>
                  <option value="api">External API อย่างเดียว</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">API Endpoint URL</label>
                <input
                  type="url"
                  value={draftApiConfig.apiUrl}
                  onChange={(e) => setDraftApiConfig((p) => ({ ...p, apiUrl: e.target.value }))}
                  placeholder="https://api.example.com/repair-jobs"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">Query Param คำค้นหา</label>
                  <input
                    type="text"
                    value={draftApiConfig.searchParam}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, searchParam: e.target.value }))}
                    placeholder="q"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">Query Param ประเภทงาน</label>
                  <input
                    type="text"
                    value={draftApiConfig.typeParam}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, typeParam: e.target.value }))}
                    placeholder="type"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">ค่าสำหรับ "รับเครื่องซ่อม"</label>
                  <input
                    type="text"
                    value={draftApiConfig.receiveValue}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, receiveValue: e.target.value }))}
                    placeholder="1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">ค่าสำหรับ "ส่งเครื่องจบงาน"</label>
                  <input
                    type="text"
                    value={draftApiConfig.completeValue}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, completeValue: e.target.value }))}
                    placeholder="2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">Auth Header</label>
                  <input
                    type="text"
                    value={draftApiConfig.authHeaderName}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, authHeaderName: e.target.value }))}
                    placeholder="Authorization"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">Token / API Key (ถ้ามี)</label>
                  <input
                    type="text"
                    value={draftApiConfig.authHeaderValue}
                    onChange={(e) => setDraftApiConfig((p) => ({ ...p, authHeaderValue: e.target.value }))}
                    placeholder="Bearer xxx..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-3.5 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-bold mb-1">ตัวอย่าง JSON Fields ที่รองรับอัตโนมัติ:</div>
                <code className="block font-mono text-[11px] break-all text-indigo-600 dark:text-indigo-300">
                  {`[{ "jobNumber": "JOB-001", "stage": "1" | "2", "assetNumber": "...", "serialNumber": "...", "equipmentModel": "...", "problemDescription": "...", "companyName": "...", "status": "..." }]`}
                </code>
              </div>

              {apiTestResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    apiTestResult.ok
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                  }`}
                >
                  {apiTestResult.ok ? <Check size={16} /> : <AlertCircle size={16} />}
                  {apiTestResult.msg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleTestApi}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer border-0"
                >
                  ทดสอบเชื่อมต่อ API
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowApiModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs cursor-pointer border-0"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={savingApi}
                    onClick={handleSaveApiConfig}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-md cursor-pointer border-0"
                  >
                    <ArrowRight size={14} />
                    {savingApi ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
