import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FormProvider, useForm } from 'react-hook-form';
import { CheckCircle2, ChevronLeft, ChevronRight, Crosshair, Pencil, Save, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { deleteLocalDraft, getLocalDraft, saveLocalDraft } from '../../services/drafts';
import { submitDraft, syncDraft, toPayload } from '../../services/surveySync';
import { useDuty } from '../../hooks/useDuty';
import { getFix } from '../../utils/device';
import { fmtCoords, fmtDateTime } from '../../utils/format';
import { PRIVACY_NOTICE } from '../../utils/constants';
import { Check, ErrorState, Field, GpsBadge, RiskBadge, Section, Spinner } from '../../components/common/ui';
import { Facts, sections, supplierFacts } from '../../components/common/SurveyDetails';
import MapView from '../../components/common/MapView';
import PhotoCapture from '../../components/agent/PhotoCapture';
import { AddressFields, BusinessStep, FinanceStep, OwnerStep, ProductStep } from '../../components/agent/SurveySteps';
import { selectOnline, store } from '../../store';

const STEPS = ['Owner', 'Business', 'Address', 'Products & suppliers', 'Finance & digital', 'Evidence', 'Review'];
const FIELDS = ['area', 'owner', 'business', 'address', 'products', 'suppliers', 'financial', 'digital', 'agentRemarks', 'ownerFeedback', 'consent'];

const emptyData = () => ({
  area: '', owner: {}, business: { types: [] }, address: {}, products: [{}], suppliers: [], financial: {},
  digital: { paymentMethods: [] }, consent: { given: false, ownerPhotoConsent: false },
});
const newDraft = (userId) => ({
  clientRequestId: crypto.randomUUID(), userId, data: emptyData(), photos: [], gps: {}, step: 0, startedAt: new Date().toISOString(),
});
const toFix = (fix) => ({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, capturedAt: new Date(fix.timestamp).toISOString() });

/** Builds a local working copy of a draft or correction that already exists on the server. */
function fromServer(survey, userId) {
  const data = emptyData();
  for (const key of FIELDS) if (survey[key] != null) data[key] = survey[key];
  data.area = survey.area?._id || '';
  if (!data.products.length) data.products = [{}];
  return {
    clientRequestId: survey.clientRequestId, userId, serverId: survey._id, surveyId: survey.surveyId, status: survey.status,
    adminRemarks: survey.adminRemarks, submitted: Boolean(survey.submittedAt), data, step: 0, gps: survey.gps || {},
    startedAt: survey.startedAt, completedAt: survey.completedAt, capturedOffline: survey.capturedOffline,
    photos: survey.photos.map((p) => ({ key: p.upload, type: p.type, uploadId: p.upload, url: p.url })),
  };
}

export default function SurveyForm() {
  const { draftId } = useParams();
  const userId = useSelector((s) => s.auth.user._id);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const [fresh] = useState(() => (draftId ? null : newDraft(userId)));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!draftId) return fresh;
      const local = await getLocalDraft(draftId);
      if (local?.userId === userId) return local;
      if (!/^[a-f\d]{24}$/i.test(draftId)) throw new Error('This draft is no longer on this device.');
      const survey = (await api.get(`/surveys/${draftId}`)).data.data;
      if (!['draft', 'correction_required'].includes(survey.status)) {
        navigate(`/agent/surveys/${survey._id}`, { replace: true });
        return null;
      }
      return (await getLocalDraft(survey.clientRequestId)) || fromServer(survey, userId);
    })()
      .then((d) => { if (!cancelled && d) setDraft(d); })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); });
    return () => { cancelled = true; };
  }, [draftId, userId, fresh, navigate]);

  if (error) return <ErrorState message={error} />;
  if (!draft) return <Spinner />;
  return <Wizard key={draft.clientRequestId} initial={draft} />;
}

function Wizard({ initial }) {
  const navigate = useNavigate();
  const online = useSelector(selectOnline);
  const duty = useDuty();
  const form = useForm({ defaultValues: initial.data, mode: 'onTouched' });
  const [meta, setMeta] = useState(initial);
  const [step, setStep] = useState(initial.step || 0);
  const [busy, setBusy] = useState('');
  const [locating, setLocating] = useState(false);
  const [result, setResult] = useState(null);
  const metaRef = useRef(initial);
  const finished = useRef(false);
  const touched = useRef(Boolean(initial.serverId || initial.savedAt));
  const [areaList, setAreaList] = useState(() => JSON.parse(localStorage.getItem('vc_areas') || '[]'));

  const persist = useCallback(async (changes = {}) => {
    if (finished.current) return metaRef.current;
    metaRef.current = { ...metaRef.current, ...changes, data: form.getValues() };
    setMeta(metaRef.current);
    await saveLocalDraft(metaRef.current);
    return metaRef.current;
  }, [form]);

  // Autosave shortly after any answer changes, so nothing is lost if the connection or the app goes away.
  useEffect(() => {
    let timer;
    const subscription = form.watch(() => {
      touched.current = true;
      clearTimeout(timer);
      timer = setTimeout(() => persist(), 600);
    });
    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
      if (touched.current) persist();
    };
  }, [form, persist]);

  useEffect(() => {
    api.get('/areas/my').then((r) => setAreaList(r.data.data)).catch(() => {});
  }, []);

  // Evidence of where and when the survey began.
  useEffect(() => {
    if (metaRef.current.gps.start || metaRef.current.submitted) return;
    getFix().then((fix) => persist({ gps: { ...metaRef.current.gps, start: toFix(fix) } })).catch(() => {});
  }, [persist]);

  const capture = useCallback(async () => {
    setLocating(true);
    try {
      const fix = await getFix();
      await persist({
        gps: { ...metaRef.current.gps, business: toFix(fix) },
        capturedOffline: !selectOnline(store.getState()),
      });
      touched.current = true;
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLocating(false);
    }
  }, [persist]);

  useEffect(() => {
    if (step === 2 && !metaRef.current.gps.business && !metaRef.current.submitted) capture();
  }, [step, capture]);

  const setPhotos = (photos) => { touched.current = true; persist({ photos }); };

  function go(target) {
    setStep(target);
    persist({ step: target, ...(target === STEPS.length - 1 && !metaRef.current.submitted && { completedAt: new Date().toISOString() }) });
    window.scrollTo({ top: 0 });
  }

  async function next() {
    const names = [['owner'], ['business'], ['address'], ['products', 'suppliers'], ['financial', 'digital'], ['consent']][step];
    if (!(await form.trigger(names, { shouldFocus: true }))) return toast.error('Please correct the highlighted fields');
    if (step === 2 && !metaRef.current.gps.business) return toast.error('Capture the business GPS location first');
    if (step === 5 && !metaRef.current.photos.some((p) => p.type === 'front')) return toast.error('A shop front photograph is required');
    go(step + 1);
  }

  async function saveDraft() {
    setBusy('save');
    try {
      const saved = await persist();
      if (!online) return toast.success('Draft saved on this device');
      metaRef.current = await syncDraft(saved);
      setMeta(metaRef.current);
      toast.success('Draft saved');
    } catch (err) {
      toast.error(`Saved on this device only. ${errorMessage(err)}`);
    } finally {
      setBusy('');
    }
  }

  async function submit() {
    if (!(await form.trigger())) return toast.error('Some fields are incomplete or invalid. Check the earlier steps.');
    if (!form.getValues('consent.given')) return toast.error('The business owner\'s consent is required');
    setBusy('submit');
    try {
      await persist();
      if (!online) {
        await persist({ queued: true });
        toast.success('Saved on this device. Open My Surveys and submit when you are online.');
        navigate('/agent/surveys');
        return;
      }
      const survey = await submitDraft(metaRef.current.clientRequestId);
      finished.current = true;
      await deleteLocalDraft(metaRef.current.clientRequestId);
      setResult(survey);
    } catch (err) {
      // Keep what the sync achieved (server id, uploaded photos) so a retry does not repeat it.
      const stored = await getLocalDraft(metaRef.current.clientRequestId);
      if (stored) metaRef.current = stored;
      if (err.request && !err.response) {
        await persist({ queued: true });
        toast.success('No connection. Saved on this device; submit it from My Surveys.');
        navigate('/agent/surveys');
        return;
      }
      toast.error(err.geoCode ? err.message : errorMessage(err), { duration: 7000 });
    } finally {
      setBusy('');
    }
  }

  if (result) {
    return (
      <div className="card space-y-3 text-center">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
        <h1 className="text-xl font-bold">Survey submitted</h1>
        <p className="text-2xl font-extrabold text-primary">{result.surveyId}</p>
        <p className="text-sm text-slate-600">{result.business?.name} is now waiting for verification.</p>
        <div className="flex justify-center gap-2"><GpsBadge status={result.verification?.gpsStatus} />{result.riskLevel !== 'low' && <RiskBadge level={result.riskLevel} />}</div>
        <button type="button" className="btn-primary btn-lg" onClick={() => { navigate('/agent', { replace: true }); navigate('/agent/survey/new'); }}>New survey</button>
        <Link to="/agent" className="btn-secondary btn-lg">Back to dashboard</Link>
      </div>
    );
  }

  const business = meta.gps.business;
  const locked = Boolean(meta.submitted);
  const values = form.getValues();
  const review = sections(toPayload({ ...meta, data: values }));
  const ownerConsent = form.watch('consent.ownerPhotoConsent');

  return (
    <FormProvider {...form}>
      <form onSubmit={(e) => e.preventDefault()} noValidate className="space-y-4 pb-20">
        <div>
          <p className="text-xs font-semibold text-slate-500">{meta.surveyId || 'New survey'} · Step {step + 1} of {STEPS.length}</p>
          <h1 className="text-xl font-bold">{STEPS[step]}</h1>
          <div role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label="Survey progress" className="mt-2 flex gap-1">
            {STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-slate-200'}`} />)}
          </div>
        </div>
        {meta.status === 'correction_required' && <p className="rounded-lg bg-amber-50 p-3 text-sm"><strong>Correction requested:</strong> {meta.adminRemarks}</p>}
        {!duty.onDuty && online && !locked && <p className="rounded-lg bg-amber-50 p-3 text-sm">You are off duty. <Link to="/agent" className="font-semibold text-primary">Start duty</Link> before surveying, or the survey will be flagged.</p>}

        <div className={`space-y-3 ${step === 0 ? '' : 'hidden'}`}>
          <p className="rounded-lg bg-blue-50 p-3 text-sm"><strong>Read to the owner first:</strong> {PRIVACY_NOTICE}</p>
          <OwnerStep />
        </div>
        <div className={`space-y-3 ${step === 1 ? '' : 'hidden'}`}><BusinessStep /></div>
        <div className={`space-y-3 ${step === 2 ? '' : 'hidden'}`}>
          <Section title="Business GPS location">
            {business ? (
              <>
                <Facts items={[['Latitude, longitude', fmtCoords(business)], ['Accuracy', `±${Math.round(business.accuracy)} m`], ['Captured', fmtDateTime(business.capturedAt)]]} />
                {business.accuracy > duty.config.maxAccuracy && <p className="mt-2 text-sm text-danger">Accuracy is poor. Step outside and capture again.</p>}
                {step === 2 && <div className="mt-3"><MapView markers={[{ id: 'b', position: business, label: 'Business' }]} fitKey={business.capturedAt} className="h-52" /></div>}
              </>
            ) : <p className="text-sm text-slate-500">{locating ? 'Getting GPS location…' : 'Not captured yet. Stand at the shop and capture.'}</p>}
            {!locked && <button type="button" className="btn-secondary btn-lg mt-3" onClick={capture} disabled={locating}><Crosshair className="size-5" />{locating ? 'Locating…' : business ? 'Capture again' : 'Capture location'}</button>}
          </Section>
          <AddressFields areas={areaList} />
        </div>
        <div className={`space-y-5 ${step === 3 ? '' : 'hidden'}`}><ProductStep /></div>
        <div className={`space-y-3 ${step === 4 ? '' : 'hidden'}`}><FinanceStep /></div>
        <div className={`space-y-3 ${step === 5 ? '' : 'hidden'}`}>
          <PhotoCapture label="Shop front photograph" type="front" required photos={meta.photos} onChange={setPhotos} />
          <PhotoCapture label="Shop interior (optional)" type="interior" photos={meta.photos} onChange={setPhotos} />
          <Check label="The owner agrees to be photographed" {...form.register('consent.ownerPhotoConsent')} />
          <PhotoCapture label="Business owner (optional, needs consent)" type="owner" disabled={!ownerConsent} photos={meta.photos} onChange={setPhotos} />
          <PhotoCapture label="Additional photographs" type="other" multiple photos={meta.photos} onChange={setPhotos} />
          <Field label="Agent remarks" as="textarea" rows={2} {...form.register('agentRemarks')} />
          <Field label="Business owner feedback" as="textarea" rows={2} {...form.register('ownerFeedback')} />
        </div>

        {step === 6 && (
          <div className="space-y-3">
            {[
              ['Owner', 0, <Facts key="o" items={review.owner} />],
              ['Business', 1, <Facts key="b" items={review.business} />],
              ['Address', 2, <Facts key="a" items={[...review.address, ['GPS', business ? `${fmtCoords(business)} (±${Math.round(business.accuracy)} m)` : 'Missing']]} />],
              ['Products and suppliers', 3, (
                <div key="p" className="space-y-3">
                  <Facts items={[['Products', values.products.map((p) => p.name).filter(Boolean)]]} />
                  {values.suppliers.map((s, i) => <Facts key={i} items={supplierFacts(s).filter(([, v]) => v)} />)}
                </div>
              )],
              ['Finance and digital', 4, <Facts key="f" items={review.financial} />],
              ['Evidence', 5, <Facts key="e" items={[['Photographs', `${meta.photos.length} attached`], ['Agent remarks', values.agentRemarks], ['Owner feedback', values.ownerFeedback]]} />],
            ].map(([title, target, content]) => (
              <Section key={title} title={title} actions={<button type="button" className="btn-secondary" onClick={() => go(target)}><Pencil className="size-4" />Edit</button>}>{content}</Section>
            ))}
            <Section title="GPS verification">
              <p className="text-sm">{business ? `Location captured ${fmtDateTime(business.capturedAt)}, accuracy ±${Math.round(business.accuracy)} m.` : 'Business location is missing.'}</p>
              <p className="mt-1 text-sm text-slate-600">{online ? 'A fresh GPS fix is taken when you submit. The server then verifies it.' : 'You are offline. This survey is not verified; it will need a fresh GPS fix when you submit.'}</p>
            </Section>
            <Check label="The business owner has heard the privacy notice and consents to this information being recorded. *" {...form.register('consent.given')} />
          </div>
        )}

        <div className="fixed inset-x-0 bottom-16 z-10 border-t border-slate-200 bg-white px-3 py-2">
          <div className="mx-auto flex max-w-2xl gap-2">
            {step > 0 && <button type="button" className="btn-secondary" onClick={() => go(step - 1)} aria-label="Previous step"><ChevronLeft className="size-5" /></button>}
            <button type="button" className="btn-secondary flex-1" onClick={saveDraft} disabled={Boolean(busy)}><Save className="size-4" />{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
            {step < STEPS.length - 1
              ? <button type="button" className="btn-primary flex-1" onClick={next}>Next<ChevronRight className="size-4" /></button>
              : <button type="button" className="btn-success flex-1" onClick={submit} disabled={Boolean(busy)}><Send className="size-4" />{busy === 'submit' ? 'Submitting…' : online ? 'Submit' : 'Save for later'}</button>}
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
