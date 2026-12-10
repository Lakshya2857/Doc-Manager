const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const Person = require('../models/Person');
const Document = require('../models/Document');
const {
  isCloudinaryConfigured,
  uploadToCloudinary,
  deleteFromCloudinary,
} = require('../config/cloudinary');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

router.get('/health', (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    cloudinaryConfigured: isCloudinaryConfigured(),
  });
});

// Get all people (optional ?q= filter)
router.get('/people', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const filter = q ? { name: { $regex: escapeRegex(q), $options: 'i' } } : {};
    const people = await Person.find(filter).sort({ createdAt: -1 }).lean();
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
    const person = await Person.create({ name });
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
    const person = await Person.findById(req.params.id).lean();
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    if (!Array.isArray(person.sections) || person.sections.length === 0) {
      person.sections = ['Aadhar Card'];
    }
    const documents = await Document.find({ personId: person._id })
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
    const person = await Person.findByIdAndUpdate(
      req.params.id,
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
    const person = await Person.findById(req.params.id);
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    const docs = await Document.find({ personId: person._id }).lean();
    await Promise.all(
      docs
        .filter((d) => d.cloudinaryPublicId)
        .map((d) => deleteFromCloudinary(d.cloudinaryPublicId, d.cloudinaryResourceType))
    );
    await Document.deleteMany({ personId: person._id });
    await person.deleteOne();
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Search documents across all people
router.get('/documents/search', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.json([]);
    }
    const regex = new RegExp(escapeRegex(q), 'i');
    const docs = await Document.find({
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
    const person = await Person.findById(req.params.id);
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
    const person = await Person.findById(req.params.id);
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
    const person = await Person.findById(req.params.id);
    if (!person) {
      return res.status(404).json({ error: 'Person not found' });
    }
    const docs = await Document.find({
      personId: person._id,
      category: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    }).lean();
    await Promise.all(
      docs
        .filter((d) => d.cloudinaryPublicId)
        .map((d) => deleteFromCloudinary(d.cloudinaryPublicId, d.cloudinaryResourceType))
    );
    await Document.deleteMany({
      personId: person._id,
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

// Upload a document for a person
router.post('/people/:id/documents', upload.single('file'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID' });
    }
    const person = await Person.findById(req.params.id);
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
      person.sections = ['Aadhar Card'];
    }
    if (!person.sections.some((s) => s.toLowerCase() === category.toLowerCase())) {
      person.sections.push(category);
      await person.save();
    }

    const docPayload = {
      personId: person._id,
      category,
      title,
      mimeType: req.file.mimetype || 'application/octet-stream',
      originalName: req.file.originalname || title,
    };

    if (isCloudinaryConfigured()) {
      const result = await uploadToCloudinary(req.file.buffer, {
        folder: `doc-manager/${person._id}`,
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

    // Fallback when CLOUDINARY_CLOUD_NAME is not set yet: store safely in MongoDB
    docPayload.fileData = req.file.buffer;
    const created = await Document.create(docPayload);
    created.fileUrl = `/api/documents/${created._id}/file`;
    await created.save();
    const clean = created.toObject();
    delete clean.fileData;
    return res.status(201).json(clean);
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
    const doc = await Document.findById(req.params.docId).select('+fileData');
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
    const doc = await Document.findByIdAndUpdate(
      req.params.docId,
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
    const doc = await Document.findById(req.params.docId);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    if (doc.cloudinaryPublicId) {
      await deleteFromCloudinary(doc.cloudinaryPublicId, doc.cloudinaryResourceType);
    }
    await doc.deleteOne();
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
