/** Read-only survey view, shared by admin detail, agent detail and the review step of the form. */
import { AlertTriangle } from 'lucide-react';
import { assetUrl } from '../../services/api';
import { fmtCoords, fmtDateTime, fmtDistance, pointOf } from '../../utils/format';
import { GPS_NOTICE } from '../../utils/constants';
import { GpsBadge, RiskBadge, Section } from './ui';
import MapView from './MapView';

const show = (v) => {
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (Array.isArray(v)) return v.join(', ') || '—';
  return v || v === 0 ? String(v) : '—';
};

export function Facts({ items }) {
  return (
    <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="text-sm font-medium break-words">{show(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function sections(s) {
  const o = s.owner || {};
  const b = s.business || {};
  const a = s.address || {};
  const f = s.financial || {};
  const d = s.digital || {};
  return {
    owner: [['Full name', o.name], ['Mobile', o.mobile], ['Alternate mobile', o.alternateMobile], ['WhatsApp', o.whatsapp], ['Email', o.email], ['Preferred language', o.preferredLanguage]],
    business: [['Business name', b.name], ['Category', b.category], ['Subcategory', b.subcategory], ['Business type', b.types], ['Ownership', b.ownershipType],
      ['Established', b.establishedYear], ['Employees', b.employees], ['Operating hours', b.operatingHours], ['GST registered', b.gstRegistered], ['GST number', b.gstNumber],
      ['Udyam registered', b.udyamRegistered], ['Website', b.website], ['Social media', b.socialMedia], ['Description', b.description]],
    address: [['Shop number', a.shopNumber], ['Street', a.street], ['Locality', a.locality], ['Market', a.market], ['Landmark', a.landmark],
      ['Village / City', a.city], ['District', a.district], ['State', a.state], ['PIN code', a.pinCode], ['Complete address', a.fullAddress]],
    financial: [['Monthly turnover', f.turnoverRange], ['Monthly sales', f.salesRange], ['Payment methods', d.paymentMethods], ['Online sales', d.onlineSales],
      ['Home delivery', d.homeDelivery], ['Billing software', d.billingSoftware], ['Inventory software', d.inventorySoftware],
      ['Wants digital solutions', d.interestedInDigital], ['Challenges', d.challenges], ['Expansion plans', d.expansionPlans]],
  };
}

export const supplierFacts = (x) => [['Supplier', x.name], ['Supplier business', x.businessName], ['Contact', x.contact], ['Contact authorised', x.contactAuthorized],
  ['City', x.city], ['State', x.state], ['Address', x.address], ['Products supplied', x.productsSupplied], ['Source', x.sourceType],
  ['Purchase frequency', x.purchaseFrequency], ['Monthly purchase value', x.monthlyPurchaseValue], ['Transport', x.transportation],
  ['Payment', x.paymentMethod], ['Credit', x.creditAvailable], ['Delivery', x.deliveryAvailable], ['Problems', x.problems], ['Wants new suppliers', x.interestedInNewSuppliers]];

export function VerificationPanel({ survey }) {
  const v = survey.verification || {};
  return (
    <Section title="Verification" actions={<div className="flex gap-2"><GpsBadge status={v.gpsStatus} /><RiskBadge level={survey.riskLevel} score={survey.riskScore} /></div>}>
      {survey.fraudFlags?.length ? (
        <ul className="mb-4 space-y-2">
          {survey.fraudFlags.map((f) => (
            <li key={f.code} className="flex gap-2 rounded-lg bg-amber-50 p-2 text-sm">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-hidden />
              <span><strong>{f.code.replaceAll('_', ' ')}</strong> (+{f.weight}): {f.message}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mb-4 text-sm text-slate-600">No automatic checks were triggered.</p>}
      <Facts items={[
        ['Inside assigned area', v.insideArea], ['Distance from tracked route', v.trackDistance == null ? null : fmtDistance(v.trackDistance)],
        ['Capture to submit distance', v.submitDistance == null ? null : fmtDistance(v.submitDistance)],
        ['Manually flagged', survey.flagged], ['Captured offline', survey.capturedOffline],
      ]} />
      <p className="mt-3 text-xs text-slate-500">These are indicators for manual review, not proof of fraud. {GPS_NOTICE}</p>
    </Section>
  );
}

export default function SurveyDetails({ survey, areas }) {
  const s = sections(survey);
  const gps = survey.gps || {};
  const business = pointOf(survey.location);
  const markers = [
    business && { id: 'business', position: business, label: 'Business location' },
    gps.submission && { id: 'submission', position: gps.submission, color: '#f59e0b', label: 'Where it was submitted' },
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <Section title="Business owner"><Facts items={s.owner} /></Section>
      <Section title="Business"><Facts items={s.business} /></Section>
      <Section title="Address and location">
        <Facts items={[...s.address, ['Coordinates', fmtCoords(business)], ['GPS accuracy', gps.business && `±${Math.round(gps.business.accuracy)} m`], ['Captured at', fmtDateTime(gps.business?.capturedAt)]]} />
        {markers.length > 0 && <div className="mt-4"><MapView markers={markers} areas={areas} fitKey={survey._id} className="h-64" /></div>}
      </Section>
      <Section title={`Products (${survey.products?.length || 0})`}>
        {survey.products?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr>{['Product', 'Category', 'Brands', 'Price range'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {survey.products.map((p, i) => <tr key={i}><td className="td">{show(p.name)}</td><td className="td">{show(p.category)}</td><td className="td">{show(p.brands)}</td><td className="td">{show(p.priceRange)}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-slate-500">None recorded.</p>}
      </Section>
      <Section title={`Suppliers (${survey.suppliers?.length || 0})`}>
        {survey.suppliers?.length
          ? <div className="space-y-4 divide-y divide-slate-100">{survey.suppliers.map((x, i) => <div key={i} className="pt-2"><Facts items={supplierFacts(x)} /></div>)}</div>
          : <p className="text-sm text-slate-500">None recorded.</p>}
      </Section>
      <Section title="Financial and digital"><Facts items={s.financial} /></Section>
      <Section title="Evidence">
        {survey.photos?.length > 0 ? (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {survey.photos.map((p, i) => (
              <figure key={i}>
                <a href={assetUrl(p.url)} target="_blank" rel="noreferrer"><img src={assetUrl(p.url)} alt={`${p.type} photograph`} className="aspect-square w-full rounded-lg object-cover" /></a>
                <figcaption className="mt-1 text-xs text-slate-500 capitalize">{p.type}</figcaption>
              </figure>
            ))}
          </div>
        ) : <p className="mb-4 text-sm text-slate-500">No photographs.</p>}
        <Facts items={[
          ['Started', fmtDateTime(survey.startedAt)], ['Completed', fmtDateTime(survey.completedAt)], ['Submitted', fmtDateTime(survey.submittedAt)],
          ['Submission coordinates', fmtCoords(gps.submission)], ['Submission accuracy', gps.submission && `±${Math.round(gps.submission.accuracy)} m`],
          ['Agent remarks', survey.agentRemarks], ['Owner feedback', survey.ownerFeedback],
          ['Consent', survey.consent?.given ? `Given ${fmtDateTime(survey.consent.at)}` : 'Not recorded'], ['Owner photo consent', survey.consent?.ownerPhotoConsent],
        ]} />
      </Section>
    </div>
  );
}

export const Timeline = ({ entries = [] }) => (
  <Section title="Timeline">
    <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
      {entries.map((e, i) => (
        <li key={i} className="text-sm">
          <p className="font-semibold">{e.action}</p>
          <p className="text-xs text-slate-500">{e.byName} · {fmtDateTime(e.at)}</p>
          {e.note && <p className="text-slate-600">{e.note}</p>}
        </li>
      ))}
    </ol>
  </Section>
);
