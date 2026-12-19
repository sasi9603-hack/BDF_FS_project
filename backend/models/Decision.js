const mongoose = require('mongoose');

const decisionSchema = new mongoose.Schema(
  {
    paper_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Paper',
      required: [true, 'Paper reference is required'],
      unique: true,
    },
    chair_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Program Chair reference is required'],
    },
    decision: {
      type: String,
      required: [true, 'Decision is required'],
      enum: {
        values: ['accepted', 'rejected', 'revision_required'],
        message: 'Decision must be accepted, rejected, or revision_required',
      },
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: { createdAt: 'decided_at', updatedAt: 'updated_at' },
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

module.exports = mongoose.model('Decision', decisionSchema);
