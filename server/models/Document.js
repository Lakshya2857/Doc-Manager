const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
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
    isChunked: {
      type: Boolean,
      default: false,
    },
    chunkUploadId: {
      type: String,
      default: '',
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
