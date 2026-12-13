const mongoose = require('mongoose');

const fileChunkSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    uploadId: {
      type: String,
      required: true,
      index: true,
    },
    index: {
      type: Number,
      required: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
  },
  { timestamps: true }
);

fileChunkSchema.index({ uploadId: 1, index: 1 }, { unique: true });

module.exports = mongoose.model('FileChunk', fileChunkSchema);
