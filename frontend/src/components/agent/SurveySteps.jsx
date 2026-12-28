/** Fields for steps 1-5 of the survey. Steps stay mounted so react-hook-form keeps validating them. */
import { useFieldArray, useFormContext } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Check, Field } from '../common/ui';
import { BUSINESS_TYPES, CATEGORIES } from '../../utils/constants';
import { emailPattern, phonePattern, pinPattern } from '../../utils/rules';

function useInput() {
  const { register, formState: { errors } } = useFormContext();
  return (name, label, rules = {}, props = {}) => (
    <Field label={label} required={Boolean(rules.required)} error={name.split('.').reduce((o, k) => o?.[k], errors)} {...props} {...register(name, rules)} />
  );
}
const required = { required: 'This field is required' };
const phone = { pattern: phonePattern };
const tel = { type: 'tel', inputMode: 'numeric', maxLength: 10 };
const choose = (values) => ({ as: 'select', options: ['', ...values] });
const YES_NO = ['Yes', 'No'];
const MONEY = ['Below ₹50,000', '₹50,000 – 2 lakh', '₹2 – 5 lakh', '₹5 – 10 lakh', '₹10 – 25 lakh', 'Above ₹25 lakh', 'Prefer not to say'];

export function OwnerStep() {
  const input = useInput();
  return (
    <>
      {input('owner.name', 'Owner full name', required, { autoComplete: 'off' })}
      {input('owner.mobile', 'Mobile number', { ...required, ...phone }, tel)}
      {input('owner.alternateMobile', 'Alternate mobile', phone, tel)}
      {input('owner.whatsapp', 'WhatsApp number', phone, tel)}
      {input('owner.email', 'Email address', { pattern: emailPattern }, { type: 'email' })}
      {input('owner.preferredLanguage', 'Preferred language', {}, choose(['Hindi', 'English', 'Marathi', 'Gujarati', 'Bengali', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Punjabi', 'Odia', 'Urdu', 'Other']))}
    </>
  );
}

const Group = ({ legend, children, error }) => (
  <fieldset>
    <legend className="label">{legend}</legend>
    <div className="grid grid-cols-2 gap-2">{children}</div>
    {error && <p role="alert" className="mt-1 text-xs font-medium text-danger">{error.message}</p>}
  </fieldset>
);

export function BusinessStep() {
  const input = useInput();
  const { register, formState: { errors } } = useFormContext();
  return (
    <>
      {input('business.name', 'Shop or business name', required)}
      {input('business.category', 'Business category', required, choose(CATEGORIES))}
      {input('business.subcategory', 'Subcategory')}
      <Group legend="Business type *" error={errors.business?.types}>
        {BUSINESS_TYPES.map((t) => <Check key={t} label={t} value={t} {...register('business.types', { validate: (v) => Boolean(v?.length) || 'Choose at least one' })} />)}
      </Group>
      {input('business.description', 'Description', {}, { as: 'textarea', rows: 2 })}
      {input('business.ownershipType', 'Ownership type', {}, choose(['Proprietorship', 'Partnership', 'Private Limited', 'LLP', 'Family business', 'Cooperative', 'Other']))}
      {input('business.establishedYear', 'Established year', { min: { value: 1800, message: 'Check the year' }, max: { value: new Date().getFullYear(), message: 'Check the year' } }, { type: 'number' })}
      {input('business.employees', 'Number of employees', { min: { value: 0, message: 'Cannot be negative' } }, { type: 'number' })}
      {input('business.operatingHours', 'Operating hours', {}, { placeholder: 'e.g. 9 am – 9 pm' })}
      {input('business.gstRegistered', 'GST registered?', {}, choose(YES_NO))}
      {input('business.gstNumber', 'GST number (optional)', { pattern: { value: /^\d{2}[A-Za-z]{5}\d{4}[A-Za-z][A-Za-z\d]{3}$/, message: '15 character GSTIN' } }, { maxLength: 15 })}
      {input('business.udyamRegistered', 'Udyam registered? (optional)', {}, choose(YES_NO))}
      {input('business.website', 'Website', {}, { type: 'url', placeholder: 'https://' })}
      {input('business.socialMedia', 'Social media presence')}
    </>
  );
}

export function AddressFields({ areas }) {
  const input = useInput();
  return (
    <>
      {input('area', 'Survey area', {}, { as: 'select', options: [['', 'Detect automatically'], ...areas.map((a) => [a._id, a.name])] })}
      <div className="grid gap-3 sm:grid-cols-2">
        {input('address.shopNumber', 'Shop number')}
        {input('address.street', 'Street name')}
        {input('address.locality', 'Locality')}
        {input('address.market', 'Market name')}
        {input('address.landmark', 'Landmark')}
        {input('address.city', 'Village or city', required)}
        {input('address.district', 'District', required)}
        {input('address.state', 'State', required)}
        {input('address.pinCode', 'PIN code', { ...required, pattern: pinPattern }, { inputMode: 'numeric', maxLength: 6 })}
      </div>
      {input('address.fullAddress', 'Complete business address', required, { as: 'textarea', rows: 2 })}
    </>
  );
}

function Repeater({ name, title, addLabel, render }) {
  const { control } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name });
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{title}</h3>
      {fields.map((field, i) => (
        <div key={field.id} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">#{i + 1}</span>
            <button type="button" className="btn-secondary !text-danger" onClick={() => remove(i)} aria-label={`Remove item ${i + 1}`}><Trash2 className="size-4" /></button>
          </div>
          {render(`${name}.${i}`, i)}
        </div>
      ))}
      <button type="button" className="btn-secondary btn-lg" onClick={() => append({})}><Plus className="size-5" />{addLabel}</button>
    </div>
  );
}

export function ProductStep() {
  const input = useInput();
  const { register } = useFormContext();
  return (
    <>
      <Repeater name="products" title="Products sold" addLabel="Add product" render={(p, i) => (
        <div className="grid gap-3 sm:grid-cols-2">
          {input(`${p}.name`, 'Product', i === 0 ? { required: 'Add at least one product' } : {})}
          {input(`${p}.category`, 'Product category')}
          {input(`${p}.brands`, 'Brands')}
          {input(`${p}.priceRange`, 'Price range', {}, { placeholder: 'e.g. ₹40 – ₹200' })}
        </div>
      )} />
      <Repeater name="suppliers" title="Suppliers" addLabel="Add supplier" render={(s) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {input(`${s}.name`, 'Supplier name')}
            {input(`${s}.businessName`, 'Supplier business name')}
            {input(`${s}.contact`, 'Contact number (only if the owner may share it)', phone, tel)}
            {input(`${s}.city`, 'City')}
            {input(`${s}.state`, 'State')}
            {input(`${s}.address`, 'Address')}
            {input(`${s}.productsSupplied`, 'Products supplied')}
            {input(`${s}.sourceType`, 'Source', {}, choose(['Local market', 'Wholesale market', 'Manufacturer', 'Distributor', 'Online platform']))}
            {input(`${s}.purchaseFrequency`, 'Purchase frequency', {}, choose(['Daily', 'Weekly', 'Fortnightly', 'Monthly', 'Seasonal']))}
            {input(`${s}.monthlyPurchaseValue`, 'Approx. monthly purchase', {}, choose(MONEY))}
            {input(`${s}.transportation`, 'Transportation', {}, choose(['Own vehicle', 'Supplier delivers', 'Transport service', 'Courier', 'Other']))}
            {input(`${s}.paymentMethod`, 'Payment method', {}, choose(['Cash', 'UPI', 'Bank transfer', 'Cheque', 'Credit']))}
            {input(`${s}.problems`, 'Supplier problems', {}, { as: 'textarea', rows: 2, className: 'sm:col-span-2' })}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check label="Owner authorised sharing this contact" {...register(`${s}.contactAuthorized`)} />
            <Check label="Credit available" {...register(`${s}.creditAvailable`)} />
            <Check label="Delivery available" {...register(`${s}.deliveryAvailable`)} />
            <Check label="Interested in new suppliers" {...register(`${s}.interestedInNewSuppliers`)} />
          </div>
        </>
      )} />
    </>
  );
}

export function FinanceStep() {
  const input = useInput();
  const { register } = useFormContext();
  return (
    <>
      <p className="rounded-lg bg-blue-50 p-3 text-sm">Financial questions are optional. Skip anything the owner does not want to answer.</p>
      {input('financial.turnoverRange', 'Approx. monthly turnover', {}, choose(MONEY))}
      {input('financial.salesRange', 'Approx. monthly sales', {}, choose(MONEY))}
      <Group legend="Accepted payment methods">
        {['Cash', 'UPI', 'Card', 'Credit', 'Bank Transfer'].map((m) => <Check key={m} label={m} value={m} {...register('digital.paymentMethods')} />)}
      </Group>
      <div className="grid gap-2 sm:grid-cols-2">
        {[['onlineSales', 'Sells online'], ['homeDelivery', 'Offers home delivery'], ['billingSoftware', 'Uses billing software'],
          ['inventorySoftware', 'Uses inventory software'], ['interestedInDigital', 'Interested in digital solutions']].map(([k, label]) => <Check key={k} label={label} {...register(`digital.${k}`)} />)}
      </div>
      {input('digital.challenges', 'Business challenges', {}, { as: 'textarea', rows: 3 })}
      {input('digital.expansionPlans', 'Expansion plans', {}, { as: 'textarea', rows: 3 })}
    </>
  );
}
