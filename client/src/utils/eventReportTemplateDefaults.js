import {
  DEFAULT_STIC_OUTCOMES,
  OUTCOME_HIGHLIGHT_PHRASES,
  getDataUrlImageDimensions
} from '../../../shared/eventReportPaginator.mjs';

export { DEFAULT_STIC_OUTCOMES, OUTCOME_HIGHLIGHT_PHRASES };

export function createDefaultEventPictures() {
  return [];
}

export function generateAiContextKey() {
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_TEMPLATE_META = {
  templateId: 'srit-official-master',
  templateName: 'SRIT Event Report Template (Official Master)',
  originalFileName: 'Copy of REPORT_STIC.pdf',
  isMasterProtected: true,
  collegeNameLine1: 'Srinivasa Ramanujan',
  collegeNameLine2: 'Institute of Technology',
  accreditationLine: 'AUTONOMOUS  |  NBA  |  NAAC "A" GRADE',
  clubCode: 'CSE-STIC',
  clubFull: 'Sustainable Technology & Innovation Club',
  sectionTitles: {
    report: 'Event Report',
    briefReport: 'Brief Report on the Event',
    outcomes: 'CSE-STIC Outcomes',
    mapping: 'Outcome Mapping',
    permission: 'Permission Letter',
    flyer: 'Event Flyer',
    pictures: 'Pictures of Event',
    feedback: 'Feedback Form'
  },
  fieldLabels: {
    title: 'Event Title',
    eventType: '1. Event Type',
    dates: '2. Date(s)',
    organizedBy: '3. Organized by',
    targetAudience: '4. Target Audience',
    coordinators: '5. Event Coordinator(s)',
    professionalBodies: '6. Professional Bodies'
  }
};

export function createDefaultEventReportData() {
  return {
    aiContextKey: generateAiContextKey(),
    templateMeta: {
      ...DEFAULT_TEMPLATE_META,
      sectionTitles: { ...DEFAULT_TEMPLATE_META.sectionTitles },
      fieldLabels: { ...DEFAULT_TEMPLATE_META.fieldLabels }
    },
    title: '',
    eventType: '',
    dates: '',
    organizedBy: 'CSE-STIC, Department of CSE',
    targetAudience: '',
    coordinators: '',
    professionalBodies: '',
    briefReportHtml: '',
    briefPdfs: [],
    outcomes: [...DEFAULT_STIC_OUTCOMES],
    permissionLetterHtml: '',
    permissionPdfs: [],
    eventFlyerHtml: '',
    flyerPdfs: [],
    eventPictures: createDefaultEventPictures(),
    feedbackFormHtml: '',
    feedbackPdfs: [],
    coordinatorSignature: 'Event Coordinator',
    hodSignature: 'Head of the Department'
  };
}

/**
 * Normalize legacy drafts or AI/JSON payloads into the dynamic universal-pagination model.
 * Removes empty placeholder picture slots so "Pictures of Event" is strictly dynamic.
 */
export function normalizeEventReportData(raw = {}) {
  const base = createDefaultEventReportData();
  const merged = { ...base, ...(raw || {}) };
  merged.templateMeta = {
    ...DEFAULT_TEMPLATE_META,
    ...(raw?.templateMeta || {}),
    sectionTitles: {
      ...DEFAULT_TEMPLATE_META.sectionTitles,
      ...(raw?.templateMeta?.sectionTitles || {})
    },
    fieldLabels: {
      ...DEFAULT_TEMPLATE_META.fieldLabels,
      ...(raw?.templateMeta?.fieldLabels || {})
    }
  };
  if (!merged.aiContextKey) {
    merged.aiContextKey = generateAiContextKey();
  }
  if (!Array.isArray(merged.outcomes) || merged.outcomes.length === 0) {
    merged.outcomes = [...DEFAULT_STIC_OUTCOMES];
  }
  const rawPics = Array.isArray(merged.eventPictures) ? merged.eventPictures : [];
  merged.eventPictures = rawPics
    .filter((pic) => pic && typeof pic.imageDataUrl === 'string' && pic.imageDataUrl.trim().length > 0)
    .map((pic, idx) => {
      const dims =
        pic.width && pic.height
          ? { width: Number(pic.width), height: Number(pic.height) }
          : getDataUrlImageDimensions(pic.imageDataUrl) || { width: 1200, height: 800 };
      const rawCap = typeof pic.caption === 'string'
        ? pic.caption
        : typeof pic.label === 'string' && !/^fig\s*\d+\.\d+$/i.test(pic.label.trim())
        ? pic.label
        : '';
      return {
        id: pic.id || `pic-${idx + 1}-${Date.now()}`,
        imageDataUrl: pic.imageDataUrl,
        width: dims.width,
        height: dims.height,
        caption: rawCap.trim(),
        name: pic.name || `event_picture_${idx + 1}.jpg`
      };
    });

  ['briefPdfs', 'permissionPdfs', 'flyerPdfs', 'feedbackPdfs'].forEach((key) => {
    merged[key] = Array.isArray(merged[key]) ? merged[key].filter((p) => p && p.dataUrl) : [];
  });
  return merged;
}

/**
 * Convert uploaded/pasted image File into high-clarity PNG/JPEG DataURL
 * (ensuring WEBP also embeds natively inside both PDF and Word exports)
 * while maintaining original aspect ratio.
 */
export function normalizeImageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const mime = (file?.type || '').toLowerCase();
      const needsCanvasConvert = mime.includes('webp') || !/^data:image\/(png|jpeg|jpg);base64,/i.test(rawDataUrl);

      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        const needsResize = img.naturalWidth > maxDim || img.naturalHeight > maxDim;
        if (!needsCanvasConvert && !needsResize) {
          resolve({
            dataUrl: rawDataUrl,
            width: img.naturalWidth,
            height: img.naturalHeight,
            name: file?.name || 'image.png'
          });
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const targetW = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
        const targetH = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outMime = mime.includes('png') || mime.includes('webp') ? 'image/png' : 'image/jpeg';
        resolve({
          dataUrl: canvas.toDataURL(outMime, 0.92),
          width: targetW,
          height: targetH,
          name: file?.name || 'image.png'
        });
      };
      img.onerror = () => reject(new Error('Invalid image data.'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
