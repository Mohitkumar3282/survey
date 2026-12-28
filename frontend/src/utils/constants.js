export const CATEGORIES = ['Grocery', 'Clothing', 'Electronics', 'Medical', 'Hardware', 'Automobile', 'Restaurant', 'Agriculture', 'Furniture', 'Stationery', 'Wholesale', 'Manufacturing', 'Other'];
export const BUSINESS_TYPES = ['Retailer', 'Wholesaler', 'Distributor', 'Manufacturer', 'Service Provider'];
export const STATUS_LABELS = {
  draft: 'Draft', submitted: 'Submitted', pending_verification: 'Pending Verification', approved: 'Approved',
  rejected: 'Rejected', correction_required: 'Correction Required',
};
export const GPS_LABELS = { pending: 'Not checked', verified: 'Verified', warning: 'Warning', failed: 'Failed', unverified_offline: 'Offline, unverified' };
export const AGENT_STATES = {
  live: { label: 'Recently updated', color: '#16a34a' },
  delayed: { label: 'Delayed or low accuracy', color: '#eab308' },
  lost: { label: 'Stale or connection lost', color: '#dc2626' },
  off: { label: 'Off duty (last known)', color: '#94a3b8' },
};
export const GPS_NOTICE = 'Browser GPS comes from the device and can be inaccurate or spoofed. Tracking works only while this app is open in the foreground with the screen on.';
export const PRIVACY_NOTICE = 'Vyapar Connect India collects business and contact details, shop photographs and the shop location to build a local business directory and to connect businesses with suppliers and digital services. Sharing financial details is optional. You may ask for your information to be corrected or deleted.';
