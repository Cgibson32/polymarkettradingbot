import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IUserHistory extends Document {
  proxyWallet: string;
  transactionHash: string;
  type: 'BUY' | 'SELL';
  side: 'BUY' | 'SELL';
  conditionId: string;
  asset: string;
  title: string;
  size: number;
  usdcSize: number;
  price: number;
  timestamp: Date;
  bot: boolean;
  botExcutedTime: number;
  myBoughtSize: number;
  outcome: string;
  name: string;
  bio: string;
  profileImage: string;
}

const userHistorySchema = new Schema<IUserHistory>(
  {
    proxyWallet: { type: String, required: true },
    transactionHash: { type: String, required: true, index: true },
    type: { type: String, enum: ['BUY', 'SELL'], required: true },
    side: { type: String, enum: ['BUY', 'SELL'], required: true },
    conditionId: { type: String, required: true, index: true },
    asset: { type: String, required: true },
    title: { type: String, default: '' },
    size: { type: Number, required: true },
    usdcSize: { type: Number, required: true },
    price: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    bot: { type: Boolean, default: false },
    botExcutedTime: { type: Number, default: 0 },
    myBoughtSize: { type: Number, default: 0 },
    outcome: { type: String, default: '' },
    name: { type: String, default: '' },
    bio: { type: String, default: '' },
    profileImage: { type: String, default: '' },
  },
  {
    timestamps: true,
  },
);

// Compound index for efficient querying
userHistorySchema.index({ conditionId: 1, asset: 1, type: 1, bot: 1 });
userHistorySchema.index({ botExcutedTime: 1, bot: 1 });

// Cache models to avoid re-compilation
const modelCache: Map<string, Model<IUserHistory>> = new Map();

export function getUserHistoryModel(walletAddress: string): Model<IUserHistory> {
  const collectionName = `user_activities_${walletAddress.toLowerCase()}`;

  if (modelCache.has(collectionName)) {
    return modelCache.get(collectionName)!;
  }

  // Check if model already registered with mongoose
  if (mongoose.models[collectionName]) {
    const model = mongoose.models[collectionName] as Model<IUserHistory>;
    modelCache.set(collectionName, model);
    return model;
  }

  const model = mongoose.model<IUserHistory>(collectionName, userHistorySchema, collectionName);
  modelCache.set(collectionName, model);
  return model;
}
