export const ROLES = { ADMIN: 'admin', AGENT: 'agent' };

export const SURVEY_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PENDING: 'pending_verification',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CORRECTION: 'correction_required',
};

export const EDITABLE_STATUSES = [SURVEY_STATUS.DRAFT, SURVEY_STATUS.CORRECTION];

export const BUSINESS_CATEGORIES = [
  'Grocery', 'Clothing', 'Electronics', 'Medical', 'Hardware', 'Automobile', 'Restaurant',
  'Agriculture', 'Furniture', 'Stationery', 'Wholesale', 'Manufacturing', 'Other',
];

export const BUSINESS_TYPES = ['Retailer', 'Wholesaler', 'Distributor', 'Manufacturer', 'Service Provider'];

export const TIMEZONE = 'Asia/Kolkata';
