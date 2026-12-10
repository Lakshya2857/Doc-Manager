const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'Aadhar Card',
    },
    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
      maxlength: 160,
    },
    fileUrl: {
      type: String,
      default: '',
    },
    cloudinaryPublicId: {
      type: String,
      default: '',
    },
    cloudinaryResourceType: {
      type: String,
      default: 'image',
    },
    mimeType: {
      type: String,
      default: 'application/octet-stream',
    },
    originalName: {
      type: String,
      default: '',
    },
    fileData: {
      type: Buffer,
      select: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
