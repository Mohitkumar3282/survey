import { Schema, model, ref, pointSchema } from './shared.js';
import { SURVEY_STATUS } from '../utils/constants.js';

const S = String;
const N = Number;
const B = Boolean;

const fix = new Schema({ lat: N, lng: N, accuracy: N, capturedAt: Date }, { _id: false });

const surveySchema = new Schema(
  {
    surveyId: { type: S, required: true, unique: true },
    clientRequestId: { type: S, required: true },
    agent: ref('User', { required: true, index: true }),
    area: ref('Area', { index: true }),
    owner: { name: S, mobile: S, alternateMobile: S, whatsapp: S, email: S, preferredLanguage: S },
    business: {
      name: S, category: S, subcategory: S, description: S, types: [S], ownershipType: S,
      establishedYear: N, employees: N, operatingHours: S, gstRegistered: S, gstNumber: S,
      udyamRegistered: S, website: S, socialMedia: S,
    },
    address: {
      shopNumber: S, street: S, locality: S, market: S, landmark: S, city: S, district: S,
      state: S, pinCode: S, fullAddress: S,
    },
    location: { type: pointSchema },
    products: [{ _id: false, name: S, category: S, brands: S, priceRange: S }],
    suppliers: [{
      _id: false, name: S, businessName: S, contact: S, contactAuthorized: B, city: S, state: S, address: S,
      productsSupplied: S, sourceType: S, purchaseFrequency: S, monthlyPurchaseValue: S, transportation: S,
      paymentMethod: S, creditAvailable: B, deliveryAvailable: B, problems: S, interestedInNewSuppliers: B,
    }],
    financial: { turnoverRange: S, salesRange: S },
    digital: {
      paymentMethods: [S], onlineSales: B, homeDelivery: B, billingSoftware: B, inventorySoftware: B,
      interestedInDigital: B, challenges: S, expansionPlans: S,
    },
    photos: [{ _id: false, upload: ref('Upload'), type: { type: S, enum: ['front', 'interior', 'owner', 'other'] }, sha256: S }],
    gps: { start: fix, business: fix, submission: fix },
    startedAt: Date,
    completedAt: Date,
    submittedAt: { type: Date, index: true },
    capturedOffline: { type: B, default: false },
    agentRemarks: S,
    ownerFeedback: S,
    consent: { given: B, at: Date, noticeVersion: S, ownerPhotoConsent: B },
    verification: {
      gpsStatus: { type: S, enum: ['pending', 'verified', 'warning', 'failed', 'unverified_offline'], default: 'pending' },
      insideArea: B,
      trackDistance: N,
      submitDistance: N,
      checkedAt: Date,
      reviewedBy: ref('User'),
      reviewedAt: Date,
    },
    riskScore: { type: N, default: 0 },
    riskLevel: { type: S, enum: ['low', 'medium', 'high'], default: 'low', index: true },
    fraudFlags: [{ _id: false, code: S, message: S, weight: N }],
    flagged: { type: B, default: false, index: true },
    status: { type: S, enum: Object.values(SURVEY_STATUS), default: SURVEY_STATUS.DRAFT, index: true },
    adminRemarks: S,
    duplicateOf: ref('Survey'),
    duplicateReviewed: { type: B, default: false },
    anonymisedAt: Date,
    timeline: [{ _id: false, action: S, by: ref('User'), byName: S, at: { type: Date, default: Date.now }, note: S }],
  },
  { timestamps: true },
);

surveySchema.index({ agent: 1, clientRequestId: 1 }, { unique: true });
surveySchema.index({ agent: 1, status: 1, submittedAt: -1 });
surveySchema.index({ status: 1, submittedAt: -1 });
surveySchema.index({ 'business.category': 1, status: 1 });
surveySchema.index({ 'owner.mobile': 1 });
surveySchema.index({ 'photos.sha256': 1 });
surveySchema.index({ location: '2dsphere' });

export const Survey = model('Survey', surveySchema);
