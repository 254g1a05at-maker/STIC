export const DEFAULT_STIC_OUTCOMES = [
  'Explore high-performance computing (HPC), AI, cybersecurity and embedded systems through hands-on STIC workshops.',
  'Apply classroom concepts in labs and industry-led projects to build sustainable solutions, such as sensors that track water use on campus.',
  'Analyse technical problems in teams, test solutions and communicate results through project reports and presentations.',
  'Connect with industry experts, researchers, trainers and fellow students to find mentors and partners for future projects.'
];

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
    feedbackFormHtml: '',
    coordinatorSignature: 'Event Coordinator',
    hodSignature: 'Head of the Department'
  };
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
