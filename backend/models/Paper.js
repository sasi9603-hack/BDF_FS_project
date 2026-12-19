const mongoose = require('mongoose');

const paperSchema = new mongoose.Schema(
  {
    author_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author reference is required'],
      index: true,
    },
    track_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Track',
      required: [true, 'Track reference is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters long'],
    },
    abstract: {
      type: String,
      required: [true, 'Abstract is required'],
      trim: true,
      minlength: [20, 'Abstract must be at least 20 characters long'],
    },
    keywords: {
      type: String,
      trim: true,
      default: '',
    },
    pdf_path: {
      type: String,
      required: [true, 'PDF file path is required'],
    },
    original_filename: {
      type: String,
      default: 'manuscript.pdf',
    },
    file_size: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: {
        values: ['submitted', 'under_review', 'accepted', 'rejected', 'revision_required'],
        message: 'Invalid paper status',
      },
      default: 'submitted',
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'submitted_at', updatedAt: 'updated_at' },
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

paperSchema.index({ title: 'text', abstract: 'text', keywords: 'text' });

module.exports = mongoose.model('Paper', paperSchema);
