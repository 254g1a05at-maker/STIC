const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadsBase = path.join(__dirname, '..', 'uploads');

// Ensure upload subdirectories exist
const subdirs = ['photos', 'videos', 'documents', 'receipts', 'posters', 'avatars', 'templates', 'generated'];
subdirs.forEach(dir => {
  const dirPath = path.join(uploadsBase, dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
});

// Dangerous extensions to strictly reject
const DANGEROUS_EXTENSIONS = [
  '.exe', '.bat', '.cmd', '.sh', '.bash', '.bin', '.js', '.mjs',
  '.php', '.py', '.pl', '.vbs', '.scr', '.msi', '.com', '.wsf'
];

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    let folder = 'documents';
    if (file.fieldname === 'photo' || file.fieldname === 'pictures' || file.fieldname === 'picture') folder = 'photos';
    else if (file.fieldname === 'video') folder = 'videos';
    else if (file.fieldname === 'receipt') folder = 'receipts';
    else if (file.fieldname === 'poster') folder = 'posters';
    else if (file.fieldname === 'avatar') folder = 'avatars';
    else if (
      file.fieldname === 'template' ||
      file.fieldname === 'template_file' ||
      (req.originalUrl && req.originalUrl.includes('custom-templates'))
    ) folder = 'templates';
    else if (req.query.type && subdirs.includes(req.query.type)) folder = req.query.type;

    cb(null, path.join(uploadsBase, folder));
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, `${cleanBase}-${uniqueSuffix}${ext}`);
  }
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (DANGEROUS_EXTENSIONS.includes(ext)) {
    return cb(new Error('Dangerous file format rejected for security.'), false);
  }
  cb(null, true);
}

// 100MB file size limit for uploads, 25MB field limit for JSON payloads
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024,
    fieldSize: 25 * 1024 * 1024
  }
});

// Cloudinary configuration (used automatically when env vars are present)
let cloudinaryClient = null;
function isCloudinaryEnabled() {
  const hasUrl = Boolean((process.env.CLOUDINARY_URL || '').trim());
  const hasKeys = Boolean(
    (process.env.CLOUDINARY_CLOUD_NAME || '').trim() &&
    (process.env.CLOUDINARY_API_KEY || '').trim() &&
    (process.env.CLOUDINARY_API_SECRET || '').trim()
  );
  return hasUrl || hasKeys;
}

function getCloudinary() {
  if (!isCloudinaryEnabled()) return null;
  if (!cloudinaryClient) {
    const { v2: cloudinary } = require('cloudinary');
    if ((process.env.CLOUDINARY_CLOUD_NAME || '').trim()) {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
        api_key: process.env.CLOUDINARY_API_KEY.trim(),
        api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
        secure: true
      });
    } else {
      cloudinary.config({ secure: true });
    }
    cloudinaryClient = cloudinary;
  }
  return cloudinaryClient;
}

function detectResourceType(file) {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || file.path || '').toLowerCase();
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.avif'].includes(ext)) {
    return 'image';
  }
  // Use 'raw' for PDF, DOCX, PPTX, XLSX, etc. so Cloudinary always delivers direct downloads
  return 'raw';
}

/**
 * Persist an uploaded multer file to Cloudinary (if configured) or return its local /uploads/... path.
 */
async function saveUploadedFile(file, folderOverride = null, options = {}) {
  if (!file) return null;

  const relFromUploads = file.path
    ? file.path.replace(uploadsBase, '').replace(/\\/g, '/')
    : '';
  const detectedFolder = folderOverride || (relFromUploads.split('/').filter(Boolean)[0] || 'documents');
  const localUrl = `/uploads/${detectedFolder}/${file.filename}`;

  const cloudinary = getCloudinary();
  if (!cloudinary) {
    return localUrl;
  }

  const resourceType = detectResourceType(file);
  const uploadOptions = {
    folder: `stic/${detectedFolder}`,
    resource_type: resourceType,
    use_filename: true,
    unique_filename: true,
    ...(resourceType === 'video' ? { format: 'mp4', chunk_size: 6000000 } : {})
  };

  let result;
  if (resourceType === 'video' && file.size > 15 * 1024 * 1024) {
    result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_large(file.path, uploadOptions, (err, res) => {
        if (err) return reject(err);
        resolve(res);
      });
    });
  } else {
    result = await cloudinary.uploader.upload(file.path, uploadOptions);
  }

  if (!options.keepLocal && file.path && fs.existsSync(file.path)) {
    try {
      fs.unlinkSync(file.path);
    } catch (e) {}
  }

  return result.secure_url;
}

/**
 * Persist an in-memory Buffer (e.g. generated DOCX/PPTX/PDF) to Cloudinary if enabled, or local disk.
 */
async function saveBufferFile(buffer, filename, folder = 'generated', options = {}) {
  const targetDir = path.join(uploadsBase, folder);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const diskPath = path.join(targetDir, filename);
  fs.writeFileSync(diskPath, buffer);

  const cloudinary = getCloudinary();
  if (!cloudinary) {
    return `/uploads/${folder}/${filename}`;
  }

  const ext = path.extname(filename).toLowerCase();
  const resourceType = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? 'image' : 'raw';
  const result = await cloudinary.uploader.upload(diskPath, {
    folder: `stic/${folder}`,
    resource_type: resourceType,
    use_filename: true,
    unique_filename: true
  });

  if (!options.keepLocal) {
    try {
      fs.unlinkSync(diskPath);
    } catch (e) {}
  }

  return result.secure_url;
}

/**
 * Delete a stored file from local disk if it lives under /uploads/.
 */
async function removeStoredFile(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return;
  if (fileUrl.startsWith('/uploads/')) {
    const localFilePath = path.join(uploadsBase, fileUrl.replace('/uploads/', ''));
    if (fs.existsSync(localFilePath)) {
      try {
        fs.unlinkSync(localFilePath);
      } catch (e) {}
    }
  }
}

module.exports = {
  upload,
  uploadsBase,
  isCloudinaryEnabled,
  saveUploadedFile,
  saveBufferFile,
  removeStoredFile
};
