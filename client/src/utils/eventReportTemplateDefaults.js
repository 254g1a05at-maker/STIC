export const DEFAULT_STIC_OUTCOMES = [
  'Student projects aligned with global impact',
  'Improved research output and innovation',
  'Strong industry–academia collaboration',
  'Contribution to NAAC / NBA / NIRF / AQAR metrics'
];

export const OUTCOME_HIGHLIGHT_PHRASES = [
  'global impact',
  'research output and innovation',
  'industry–academia collaboration',
  'industry-academia collaboration',
  'NAAC / NBA / NIRF / AQAR metrics'
];

export function createDefaultEventPictures() {
  return [
    { id: 'fig-1-1', label: 'Fig 1.1', imageDataUrl: '', name: '' },
    { id: 'fig-1-2', label: 'Fig 1.2', imageDataUrl: '', name: '' }
  ];
}

export function createDefaultEventReportData() {
  return {
    title: '',
    eventType: '',
    dates: '',
    organizedBy: 'CSE-STIC, Department of CSE',
    targetAudience: '',
    coordinators: '',
    professionalBodies: '',
    briefReportHtml: '',
    outcomes: [...DEFAULT_STIC_OUTCOMES],
    permissionLetterHtml: '',
    eventFlyerHtml: '',
    eventPictures: createDefaultEventPictures(),
    feedbackFormHtml: '',
    coordinatorSignature: 'Event Coordinator',
    hodSignature: 'Head of the Department'
  };
}

/**
 * Safely merge legacy 4-page drafts or partial AI/JSON payloads into the 6-page template model.
 */
export function normalizeEventReportData(raw = {}) {
  const base = createDefaultEventReportData();
  const merged = { ...base, ...(raw || {}) };
  if (!Array.isArray(merged.outcomes) || merged.outcomes.length === 0) {
    merged.outcomes = [...DEFAULT_STIC_OUTCOMES];
  }
  if (!Array.isArray(merged.eventPictures) || merged.eventPictures.length === 0) {
    merged.eventPictures = createDefaultEventPictures();
  } else {
    merged.eventPictures = merged.eventPictures.map((pic, idx) => ({
      id: pic?.id || `fig-1-${idx + 1}`,
      label: typeof pic?.label === 'string' && pic.label.trim() ? pic.label : `Fig 1.${idx + 1}`,
      imageDataUrl: pic?.imageDataUrl || '',
      name: pic?.name || ''
    }));
  }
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
