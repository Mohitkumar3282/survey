import { z } from 'zod';
import { BUSINESS_CATEGORIES, BUSINESS_TYPES } from '../utils/constants.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email'));
const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit Indian mobile number');
const pin = z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6 digit PIN code');
const password = z.string().min(8, 'At least 8 characters').max(72)
  .regex(/[a-z]/, 'Needs a lowercase letter').regex(/[A-Z]/, 'Needs an uppercase letter').regex(/\d/, 'Needs a number');
const text = (max = 200) => z.string().trim().max(max);
const optional = (schema) => z.union([z.literal(''), schema]).optional();
const day = optional(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const loginSchema = z.object({ email, password: z.string().min(1).max(200), portal: z.enum(['admin', 'agent']).optional() });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: password });

const agentFields = {
  name: text(100).min(2, 'Name is required'),
  email,
  phone,
  alternatePhone: optional(phone),
  address: text(300).optional(),
  city: text(80).optional(),
  state: text(80).optional(),
  pinCode: optional(pin),
  joiningDate: day,
  dailyTarget: z.coerce.number().int().min(0).max(500),
  monthlyTarget: z.coerce.number().int().min(0).max(15000),
  assignedAreas: z.array(objectId).max(50).optional(),
  profilePhoto: objectId.nullable().optional(),
};
export const createAgentSchema = z.object({ ...agentFields, temporaryPassword: password, status: z.enum(['active', 'inactive']).default('active') });
export const updateAgentSchema = z.object(agentFields).partial();
export const statusSchema = z.object({ status: z.enum(['active', 'inactive']) });
export const resetPasswordSchema = z.object({ temporaryPassword: password });

const areaObject = z.object({
  name: text(100).min(2),
  market: text(100).optional(),
  city: text(80).min(2),
  district: text(80).optional(),
  state: text(80).min(2),
  pinCode: optional(pin),
  centerLat: latitude,
  centerLng: longitude,
  radius: z.number().min(25).max(100000),
  /** Optional polygon as [[lat,lng], ...] */
  polygon: z.array(z.tuple([latitude, longitude])).max(200).refine((p) => p.length === 0 || p.length >= 3, 'A polygon needs at least 3 points').optional(),
  assignedAgents: z.array(objectId).max(200).optional(),
  startDate: day,
  endDate: day,
  dailyTarget: z.number().int().min(0).default(0),
  monthlyTarget: z.number().int().min(0).default(0),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  status: z.enum(['active', 'inactive', 'completed']).default('active'),
  instructions: text(1000).optional(),
});
export const areaSchema = areaObject;
export const areaUpdateSchema = areaObject.partial();
export const assignSchema = z.object({ agentIds: z.array(objectId).max(200) });

export const locationSchema = z.object({
  lat: latitude,
  lng: longitude,
  accuracy: z.number().min(0).max(100000),
  speed: z.number().min(0).max(200).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  timestamp: z.number().int().positive(),
  sentAt: z.number().int().positive().optional(),
});

const gpsFix = z.object({ lat: latitude, lng: longitude, accuracy: z.number().min(0).max(100000), capturedAt: z.coerce.date() });
const s = (max = 200) => text(max).optional();
const b = z.boolean().optional();

export const surveyDraftSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(64),
  area: optional(objectId),
  owner: z.object({
    name: s(100), mobile: optional(phone), alternateMobile: optional(phone), whatsapp: optional(phone),
    email: optional(email), preferredLanguage: s(40),
  }).optional(),
  business: z.object({
    name: s(150), category: optional(z.enum(BUSINESS_CATEGORIES)), subcategory: s(100), description: s(1000),
    types: z.array(z.enum(BUSINESS_TYPES)).max(5).optional(), ownershipType: s(60),
    establishedYear: optional(z.coerce.number().int().min(1800).max(2100)),
    employees: optional(z.coerce.number().int().min(0).max(100000)),
    operatingHours: s(100), gstRegistered: s(20),
    gstNumber: optional(z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]{3}$/, 'Invalid GST number')),
    udyamRegistered: s(20), website: s(200), socialMedia: s(300),
  }).optional(),
  address: z.object({
    shopNumber: s(40), street: s(), locality: s(), market: s(), landmark: s(), city: s(80), district: s(80),
    state: s(80), pinCode: optional(pin), fullAddress: s(500),
  }).optional(),
  products: z.array(z.object({ name: s(150), category: s(80), brands: s(200), priceRange: s(60) })).max(50).optional(),
  suppliers: z.array(z.object({
    name: s(100), businessName: s(150), contact: optional(phone), contactAuthorized: b, city: s(80), state: s(80),
    address: s(300), productsSupplied: s(300), sourceType: s(40), purchaseFrequency: s(40), monthlyPurchaseValue: s(40),
    transportation: s(80), paymentMethod: s(80), creditAvailable: b, deliveryAvailable: b, problems: s(500),
    interestedInNewSuppliers: b,
  })).max(30).optional(),
  financial: z.object({ turnoverRange: s(40), salesRange: s(40) }).optional(),
  digital: z.object({
    paymentMethods: z.array(z.enum(['Cash', 'UPI', 'Card', 'Credit', 'Bank Transfer'])).max(5).optional(),
    onlineSales: b, homeDelivery: b, billingSoftware: b, inventorySoftware: b, interestedInDigital: b,
    challenges: s(1000), expansionPlans: s(1000),
  }).optional(),
  photos: z.array(z.object({ upload: objectId, type: z.enum(['front', 'interior', 'owner', 'other']) })).max(10).optional(),
  gps: z.object({ start: gpsFix.optional(), business: gpsFix.optional() }).optional(),
  startedAt: z.coerce.date().optional(),
  completedAt: z.coerce.date().optional(),
  capturedOffline: b,
  agentRemarks: s(1000),
  ownerFeedback: s(1000),
  consent: z.object({ given: z.boolean(), ownerPhotoConsent: b }).optional(),
});
export const surveyUpdateSchema = surveyDraftSchema.partial();

export const submitSchema = z.object({ location: gpsFix.optional(), sentAt: z.coerce.date().optional() });

export const verifySchema = z.object({
  action: z.enum(['approve', 'reject', 'request_correction', 'flag', 'unflag', 'reopen', 'mark_duplicate', 'not_duplicate']),
  reason: s(1000),
  duplicateOf: objectId.optional(),
});

export const settingsSchema = z.object({
  gpsMaxAccuracy: z.number().int().min(5).max(5000),
  gpsMaxAge: z.number().int().min(5).max(600),
  allowedSurveyDistance: z.number().int().min(10).max(5000),
  trackingInterval: z.number().int().min(10).max(120),
  staleAfter: z.number().int().min(30).max(3600),
  minSurveyInterval: z.number().int().min(0).max(3600),
  minSurveyDuration: z.number().int().min(0).max(3600),
  maxTravelSpeedKmh: z.number().int().min(10).max(500),
  locationRetentionDays: z.number().int().min(1).max(1825),
}).partial();

/** Mandatory fields for submission, checked against the stored draft. */
export function missingForSubmit(survey) {
  const need = {
    'Owner name': survey.owner?.name,
    'Owner mobile number': survey.owner?.mobile,
    'Business name': survey.business?.name,
    'Business category': survey.business?.category,
    'Business type': survey.business?.types?.length,
    City: survey.address?.city,
    District: survey.address?.district,
    State: survey.address?.state,
    'PIN code': survey.address?.pinCode,
    'Complete address': survey.address?.fullAddress,
    'Business GPS location': survey.location?.coordinates?.length,
    'At least one product': survey.products?.some((p) => p.name),
    'Shop front photograph': survey.photos?.some((p) => p.type === 'front'),
    'Business owner consent': survey.consent?.given,
    'Consent for the owner photograph': !survey.photos?.some((p) => p.type === 'owner') || survey.consent?.ownerPhotoConsent,
  };
  return Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
}
