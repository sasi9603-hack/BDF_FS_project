const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    assignment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReviewAssignment',
      required: [true, 'Assignment reference is required'],
      unique: true,
    },
    score: {
      type: Number,
      required: [true, 'Score is required'],
      min: [1, 'Score must be at least 1'],
      max: [10, 'Score cannot exceed 10'],
      validate: {
        validator: Number.isInteger,
        message: 'Score must be an integer between 1 and 10',
      },
    },
    comments: {
      type: String,
      required: [true, 'Comments are required'],
      trim: true,
      minlength: [10, 'Comments must be at least 10 characters long'],
    },
    recommendation: {
      type: String,
      required: [true, 'Recommendation is required'],
      enum: {
        values: [
          'strong_accept',
          'accept',
          'weak_accept',
          'borderline',
          'reject',
          'strong_reject',
          'revision_required',
        ],
        message: 'Invalid recommendation value',
      },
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

module.exports = mongoose.model('Review', reviewSchema);
