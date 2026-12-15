const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const User = require('../models/User');
const Person = require('../models/Person');
const Document = require('../models/Document');
const FileChunk = require('../models/FileChunk');
const {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
} = require('../utils/auth');
const {
  isCloudinaryConfigured,
  uploadToCloudinary,
  deleteFromCloudinary,
} = require('../config/cloudinary');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

router.get('/health', (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    cloudinaryConfigured: isCloudinaryConfigured(),
  });
});

// Check whether an email already has an account
router.post('/auth/check-email', async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    const existing = await User.findOne({ email }).select('_id').lean();
    res.json({ exists: Boolean(existing), email });
  } catch (err) {
    next(err);
  }
});

// Register a new email with a simple password
router.post('/auth/register', async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }
    const existing = await User.findOne({ email }).select('_id').lean();
    if (existing) {
      return res.status(409).json({ error: 'Account already exists. Please enter your password.' });
    }

    const user = await User.create({
      email,
      passwordHash: hashPassword(password),
    });

    // Claim any legacy unclaimed records if this is the very first registered user
    const userCount = await User.countDocuments();
    if (userCount === 1) {
      await Person.updateMany(
        { userId: { $exists: false } },
        { $set: { userId: user._id } }
      );
      await Document.updateMany(
        { userId: { $exists: false } },
        { $set: { userId: user._id } }
      );
    }

    const token = signToken({ uid: user._id.toString(), email: user.email });
    res.status(201).json({
      token,
      user: { id: user._id.toString(), email: user.email },
    });
  } catch (err) {
    next(err);
  }
});

// Login with email + password
router.post('/auth/login', async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await User.findOne({ email });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Incorrect password' });
    }

    const token = signToken({ uid: user._id.toString(), email: user.email });
    res.json({
      token,
      user: { id: user._id.toString(), email: user.email },
    });
  } catch (err) {
    next(err);
  }
});

// Protected routes below
router.use(requireAuth);

// Get all people for signed-in user (optional ?q= filter)
router.get('/people', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const filter = { userId: req.user.uid };
    if (q) {
      filter.name = { $regex: escapeRegex(q), $options: 'i' };
    }
    const people = await Person.find(filter).sort({ createdAt: 1, _id: 1 }).lean();
    res.json(people);
  } catch (err) {
    next(err);
  }
});

// Add a new person
router.post('/people', async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }
    const role = req.body.role === 'staff' ? 'staff' : 'doctor';
    const person = await Person.create({
      userId: req.user.uid,
      name,
      role,
    });
    res.status(201).json(person);
  } catch (err) {
    next(err);
  }
});

// Get single person and their documents
router.get('/people/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    }).lean();
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      person.sections = ['Aadhar Card'];
    }
    const documents = await Document.find({
      personId: person._id,
      userId: req.user.uid,
    })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ person, documents });
  } catch (err) {
    next(err);
  }
});

// Rename a person
router.patch('/people/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const name = (req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }
    const person = await Person.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.uid },
      { name },
      { new: true, runValidators: true }
    ).lean();
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    res.json(person);
  } catch (err) {
    next(err);
  }
});

// Delete a person and all their documents
router.delete('/people/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    const docs = await Document.find({
      personId: person._id,
      userId: req.user.uid,
    }).lean();
    await Promise.all(
      docs
        .filter((d) => d.cloudinaryPublicId)
        .map((d) => deleteFromCloudinary(d.cloudinaryPublicId, d.cloudinaryResourceType))
    );
    const chunkIds = docs.map((d) => d.chunkUploadId).filter(Boolean);
    if (chunkIds.length > 0) {
      await FileChunk.deleteMany({ uploadId: { $in: chunkIds }, userId: req.user.uid });
    }
    await Document.deleteMany({ personId: person._id, userId: req.user.uid });
    await person.deleteOne();
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Add a new document column/section to a person
router.post('/people/:id/sections', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const name = (req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Document name is required' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      person.sections = ['Aadhar Card'];
    }
    const exists = person.sections.some(
      (s) => s.toLowerCase() === name.toLowerCase()
    );
    if (!exists) {
      person.sections.push(name);
      await person.save();
    }
    res.json(person);
  } catch (err) {
    next(err);
  }
});

// Rename a document section/field and move its documents
router.patch('/people/:id/sections', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const oldName = (req.body.oldName || '').trim();
    const newName = (req.body.newName || '').trim();
    if (!oldName || !newName) {
      return res.status(400).json({ error: 'Both old and new names are required' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      person.sections = ['Aadhar Card'];
    }
    const duplicate = person.sections.some(
      (s) =>
        s.toLowerCase() === newName.toLowerCase() &&
        s.toLowerCase() !== oldName.toLowerCase()
    );
    if (duplicate) {
      return res.status(400).json({ error: 'A field with that name already exists' });
    }
    const idx = person.sections.findIndex(
      (s) => s.toLowerCase() === oldName.toLowerCase()
    );
    if (idx === -1) {
      person.sections.push(newName);
    } else {
      person.sections[idx] = newName;
    }
    await person.save();

    await Document.updateMany(
      {
        personId: person._id,
        userId: req.user.uid,
        category: new RegExp(`^${escapeRegex(oldName)}$`, 'i'),
      },
      { $set: { category: newName } }
    );
    res.json({ person });
  } catch (err) {
    next(err);
  }
});

// Delete a custom document section and its documents
router.delete('/people/:id/sections', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const name = (req.query.name || req.body?.name || '').trim();
    if (!name || name.toLowerCase() === 'aadhar card') {
      return res.status(400).json({ error: 'Cannot remove Aadhar Card section' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    const docs = await Document.find({
      personId: person._id,
      userId: req.user.uid,
      category: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    }).lean();
    await Promise.all(
      docs
        .filter((d) => d.cloudinaryPublicId)
        .map((d) => deleteFromCloudinary(d.cloudinaryPublicId, d.cloudinaryResourceType))
    );
    const chunkIds = docs.map((d) => d.chunkUploadId).filter(Boolean);
    if (chunkIds.length > 0) {
      await FileChunk.deleteMany({ uploadId: { $in: chunkIds }, userId: req.user.uid });
    }
    await Document.deleteMany({
      personId: person._id,
      userId: req.user.uid,
      category: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    });
    person.sections = (person.sections || ['Aadhar Card']).filter(
      (s) => s.toLowerCase() !== name.toLowerCase()
    );
    await person.save();
    res.json({ person });
  } catch (err) {
    next(err);
  }
});

// Search documents across all people of the signed-in user
router.get('/documents/search', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.json([]);
    }
    const regex = new RegExp(escapeRegex(q), 'i');
    const docs = await Document.find({
      userId: req.user.uid,
      $or: [{ title: regex }, { originalName: regex }, { category: regex }],
    })
      .populate('personId', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

// Generate signed Cloudinary upload params so files up to 20 MB upload directly
router.post('/people/:id/documents/signature', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    }).lean();
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!isCloudinaryConfigured()) {
      return res.json({ enabled: false });
    }

    const { cloudinary } = require('../config/cloudinary');
    const timestamp = Math.round(Date.now() / 1000);
    const folder = `doc-manager/${req.user.uid}/${person._id}`;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder },
      process.env.CLOUDINARY_API_SECRET.trim()
    );

    return res.json({
      enabled: true,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME.trim(),
      apiKey: process.env.CLOUDINARY_API_KEY.trim(),
      timestamp,
      signature,
      folder,
    });
  } catch (err) {
    next(err);
  }
});

// Save document metadata in MongoDB after direct Cloudinary upload
router.post('/people/:id/documents/record', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }

    const category = (req.body.category || '').trim() || 'Aadhar Card';
    const originalName = String(req.body.originalName || '').trim();
    const title =
      (req.body.title || '').trim() ||
      originalName.replace(/\.[^/.]+$/, '') ||
      category;
    const fileUrl = String(req.body.fileUrl || '').trim();

    if (!fileUrl) {
      return res.status(400).json({ error: 'fileUrl is required' });
    }

    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      await Person.updateOne(
        { _id: person._id },
        { $set: { sections: ['Aadhar Card'] } }
      );
    }
    if (
      !Array.isArray(person.sections) ||
      !person.sections.some((s) => s.toLowerCase() === category.toLowerCase())
    ) {
      await Person.updateOne(
        { _id: person._id },
        { $addToSet: { sections: category } }
      );
    }

    const created = await Document.create({
      userId: req.user.uid,
      personId: person._id,
      category,
      title,
      fileUrl,
      cloudinaryPublicId: String(req.body.cloudinaryPublicId || ''),
      cloudinaryResourceType: String(req.body.cloudinaryResourceType || 'image'),
      mimeType: String(req.body.mimeType || 'application/octet-stream'),
      originalName: originalName || title,
    });

    const clean = created.toObject();
    delete clean.fileData;
    return res.status(201).json(clean);
  } catch (err) {
    next(err);
  }
});

// Upload a document for a person (fallback / small direct server upload)
router.post('/people/:id/documents', upload.single('file'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'File is required' });
    }

    const category = (req.body.category || '').trim() || 'Aadhar Card';
    const title =
      (req.body.title || '').trim() ||
      req.file.originalname.replace(/\.[^/.]+$/, '') ||
      category;

    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      await Person.updateOne(
        { _id: person._id },
        { $set: { sections: ['Aadhar Card'] } }
      );
    }
    if (
      !Array.isArray(person.sections) ||
      !person.sections.some((s) => s.toLowerCase() === category.toLowerCase())
    ) {
      await Person.updateOne(
        { _id: person._id },
        { $addToSet: { sections: category } }
      );
    }

    const docId = new mongoose.Types.ObjectId();
    const docPayload = {
      _id: docId,
      userId: req.user.uid,
      personId: person._id,
      category,
      title,
      mimeType: req.file.mimetype || 'application/octet-stream',
      originalName: req.file.originalname || title,
    };

    if (isCloudinaryConfigured()) {
      const result = await uploadToCloudinary(req.file.buffer, {
        folder: `doc-manager/${req.user.uid}/${person._id}`,
        use_filename: true,
        unique_filename: true,
      });
      docPayload.fileUrl = result.secure_url;
      docPayload.cloudinaryPublicId = result.public_id;
      docPayload.cloudinaryResourceType = result.resource_type || 'image';
      const created = await Document.create(docPayload);
      const clean = created.toObject();
      delete clean.fileData;
      return res.status(201).json(clean);
    }

    docPayload.fileData = req.file.buffer;
    docPayload.fileUrl = `/api/documents/${docId}/file`;
    const created = await Document.create(docPayload);
    const clean = created.toObject();
    delete clean.fileData;
    return res.status(201).json(clean);
  } catch (err) {
    next(err);
  }
});

// Store a single 2MB file chunk in MongoDB (bypasses Vercel 4.5MB limit & Cloudinary 10MB free cap)
router.post('/people/:id/documents/chunk', upload.single('chunk'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const uploadId = String(req.body.uploadId || '').trim();
    const index = Number(req.body.index);
    if (!uploadId || !Number.isInteger(index) || index < 0 || !req.file) {
      return res.status(400).json({ error: 'Invalid chunk upload payload' });
    }
    await FileChunk.findOneAndUpdate(
      { uploadId, index, userId: req.user.uid },
      { userId: req.user.uid, uploadId, index, data: req.file.buffer },
      { upsert: true, new: true }
    );
    res.json({ ok: true, index });
  } catch (err) {
    next(err);
  }
});

// Finalize a chunked document upload (up to 20MB+)
router.post('/people/:id/documents/complete-chunks', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findOne({
      _id: req.params.id,
      userId: req.user.uid,
    });
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    const uploadId = String(req.body.uploadId || '').trim();
    const chunkCount = Number(req.body.chunkCount);
    if (!uploadId || !Number.isInteger(chunkCount) || chunkCount < 1) {
      return res.status(400).json({ error: 'Invalid chunk metadata' });
    }

    const storedCount = await FileChunk.countDocuments({
      uploadId,
      userId: req.user.uid,
    });
    if (storedCount !== chunkCount) {
      return res.status(400).json({ error: 'Missing file chunks; please retry upload' });
    }

    const category = (req.body.category || '').trim() || 'Aadhar Card';
    const originalName = String(req.body.originalName || '').trim();
    const title =
      (req.body.title || '').trim() ||
      originalName.replace(/\.[^/.]+$/, '') ||
      category;

    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      await Person.updateOne(
        { _id: person._id },
        { $set: { sections: ['Aadhar Card'] } }
      );
    }
    if (
      !Array.isArray(person.sections) ||
      !person.sections.some((s) => s.toLowerCase() === category.toLowerCase())
    ) {
      await Person.updateOne(
        { _id: person._id },
        { $addToSet: { sections: category } }
      );
    }

    const created = await Document.create({
      userId: req.user.uid,
      personId: person._id,
      category,
      title,
      fileUrl: '',
      isChunked: true,
      chunkUploadId: uploadId,
      chunkCount,
      mimeType: String(req.body.mimeType || 'application/pdf'),
      originalName: originalName || title,
    });

    const clean = created.toObject();
    delete clean.fileData;
    return res.status(201).json(clean);
  } catch (err) {
    next(err);
  }
});

// Fetch a single stored chunk for chunked preview/download
router.get('/documents/:docId/chunk/:index', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.docId)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }
    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'Invalid chunk index' });
    }
    const doc = await Document.findOne({
      _id: req.params.docId,
      userId: req.user.uid,
    }).lean();
    if (!doc || !doc.isChunked || !doc.chunkUploadId) {
      return res.status(404).json({ error: 'Chunked document not found' });
    }
    const chunk = await FileChunk.findOne({
      uploadId: doc.chunkUploadId,
      index,
      userId: req.user.uid,
    }).lean();
    if (!chunk || !chunk.data) {
      return res.status(404).json({ error: 'Chunk not found' });
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    return res.send(chunk.data.buffer ? Buffer.from(chunk.data.buffer) : chunk.data);
  } catch (err) {
    next(err);
  }
});

// Serve stored file fallback or redirect to Cloudinary URL
router.get('/documents/:docId/file', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.docId)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }
    const doc = await Document.findOne({
      _id: req.params.docId,
      userId: req.user.uid,
    }).select('+fileData');
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (doc.fileData && doc.fileData.length > 0) {
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      const filename = encodeURIComponent(doc.originalName || doc.title || 'document');
      res.setHeader('Content-Disposition', `${disposition}; filename*=UTF-8''${filename}`);
      return res.send(doc.fileData);
    }

    if (doc.fileUrl && doc.fileUrl.startsWith('http')) {
      return res.redirect(doc.fileUrl);
    }

    return res.status(404).json({ error: 'File content not available' });
  } catch (err) {
    next(err);
  }
});

// Rename a document
router.patch('/documents/:docId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.docId)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }
    const title = (req.body.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Document title is required' });
    }
    const doc = await Document.findOneAndUpdate(
      { _id: req.params.docId, userId: req.user.uid },
      { title },
      { new: true, runValidators: true }
    ).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// Delete a document
router.delete('/documents/:docId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.docId)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }
    const doc = await Document.findOne({
      _id: req.params.docId,
      userId: req.user.uid,
    });
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    if (doc.cloudinaryPublicId) {
      await deleteFromCloudinary(doc.cloudinaryPublicId, doc.cloudinaryResourceType);
    }
    if (doc.chunkUploadId) {
      await FileChunk.deleteMany({
        uploadId: doc.chunkUploadId,
        userId: req.user.uid,
      });
    }
    await doc.deleteOne();
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
