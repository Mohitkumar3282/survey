import { Link } from 'react-router-dom';
import {
  BadgeCheck, BarChart3, ClipboardList, Handshake, MapPinned, ShieldCheck, Smartphone, Store, Target, TrendingUp, Users, WifiOff,
} from 'lucide-react';
import Brand from '../components/common/Brand';
import { PRIVACY_NOTICE } from '../utils/constants';

const NAV = [['about', 'About'], ['objectives', 'Objectives'], ['process', 'Survey Process'], ['features', 'Features'], ['benefits', 'Benefits'], ['contact', 'Contact']];
const OBJECTIVES = [
  [Store, 'Map local commerce', 'Build a reliable record of shops and businesses, market by market.'],
  [Handshake, 'Connect supply', 'Understand where goods come from and help businesses find better suppliers.'],
  [TrendingUp, 'Guide digital growth', 'Identify who is ready for UPI, billing software and online sales.'],
  [Target, 'Plan with evidence', 'Give teams area-wise data instead of guesswork.'],
];
const STEPS = [
  ['Assign', 'An administrator creates agents and gives each one an area and targets.'],
  ['Visit', 'The agent starts duty and visits businesses with a smartphone.'],
  ['Record', 'With the owner\'s consent, the agent records details, location and photos.'],
  ['Verify', 'Automatic GPS and duplicate checks support an administrator\'s review.'],
  ['Analyse', 'Approved records feed the business directory and reports.'],
];
const FEATURES = [
  [Smartphone, 'Mobile survey forms', 'Guided steps, camera capture and drafts.'],
  [MapPinned, 'Live field tracking', 'Duty-time location of agents on a map.'],
  [BadgeCheck, 'Survey verification', 'Geofences, duplicate detection and risk scores.'],
  [WifiOff, 'Works with patchy networks', 'Surveys are kept on the device until they reach the server.'],
  [BarChart3, 'Reports and exports', 'Area, category, supplier and target reports in CSV and Excel.'],
  [ShieldCheck, 'Privacy by design', 'Role-based access, consent records and audit logs.'],
];
const BENEFITS = [
  'Be listed in an organised local business directory.',
  'Hear about suppliers that match what you sell.',
  'Get relevant guidance on digital payments and business tools.',
  'Share only what you are comfortable with; financial questions are optional.',
];

const Heading = ({ children, sub }) => (
  <div className="mx-auto mb-10 max-w-2xl text-center">
    <h2 className="text-2xl font-extrabold sm:text-3xl">{children}</h2>
    {sub && <p className="mt-2 text-slate-600">{sub}</p>}
  </div>
);

export default function Landing() {
  return (
    <div className="scroll-smooth">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Brand />
          <nav aria-label="Page sections" className="order-3 flex w-full gap-4 overflow-x-auto text-sm font-medium text-slate-600 lg:order-none lg:w-auto lg:flex-1 lg:justify-center">
            {NAV.map(([id, label]) => <a key={id} href={`#${id}`} className="whitespace-nowrap hover:text-primary">{label}</a>)}
          </nav>
          <div className="ml-auto flex gap-2">
            <Link to="/agent/login" className="btn-secondary">Agent Login</Link>
            <Link to="/admin/login" className="btn-primary">Admin Login</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="bg-secondary text-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
            <p className="mb-3 text-sm font-semibold tracking-widest text-accent uppercase">Business intelligence and field surveys for India</p>
            <h1 className="max-w-3xl text-4xl font-extrabold sm:text-5xl">Connecting Local Businesses, Empowering India&apos;s Growth.</h1>
            <p className="mt-5 max-w-2xl text-lg text-slate-300">Field agents meet shopkeepers, capture verified information and turn local markets into insight that helps businesses grow.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/admin/login" className="btn-accent">Admin Login</Link>
              <Link to="/agent/login" className="btn-secondary">Agent Login</Link>
            </div>
          </div>
        </section>

        <section id="about" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <Heading>About Vyapar Connect India</Heading>
          <p className="mx-auto max-w-3xl text-center text-slate-600">
            India&apos;s neighbourhood shops, wholesalers and small manufacturers keep the economy moving, yet much of what they sell and where they buy it is undocumented.
            Vyapar Connect India collects that information respectfully, with consent, through trained field agents, and organises it in one place.
          </p>
        </section>

        <section id="objectives" className="scroll-mt-24 bg-white px-4 py-16">
          <Heading>Platform objectives</Heading>
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {OBJECTIVES.map(([Icon, title, text]) => (
              <div key={title} className="card">
                <Icon className="mb-3 size-7 text-primary" aria-hidden />
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="process" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <Heading sub="From assignment to insight in five steps.">Business survey process</Heading>
          <ol className="grid gap-4 md:grid-cols-5">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="card">
                <span className="mb-3 grid size-9 place-items-center rounded-full bg-accent font-bold">{i + 1}</span>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="scroll-mt-24 bg-white px-4 py-16">
          <Heading>Key platform features</Heading>
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, title, text]) => (
              <div key={title} className="card flex gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary"><Icon className="size-6" aria-hidden /></span>
                <div><h3 className="font-semibold">{title}</h3><p className="text-sm text-slate-600">{text}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section id="benefits" className="mx-auto max-w-4xl scroll-mt-24 px-4 py-16">
          <Heading>Benefits for local businesses</Heading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {BENEFITS.map((b) => <li key={b} className="card flex gap-3 text-sm"><Users className="size-5 shrink-0 text-success" aria-hidden />{b}</li>)}
          </ul>
        </section>

        <section id="contact" className="scroll-mt-24 bg-blue-50 px-4 py-16">
          <Heading sub="Questions about a survey, your data, or working with us?">Contact</Heading>
          <div className="card mx-auto max-w-xl text-center text-sm">
            <ClipboardList className="mx-auto mb-2 size-7 text-primary" aria-hidden />
            <p>Email <a className="font-semibold text-primary" href="mailto:contact@vyaparconnect.example">contact@vyaparconnect.example</a></p>
            <p className="mt-1 text-slate-600">Shop owners: quote your survey date and business name to request a correction or deletion.</p>
          </div>
        </section>
      </main>

      <footer className="bg-secondary px-4 py-10 text-sm text-slate-400">
        <div className="mx-auto max-w-6xl space-y-4">
          <Brand light />
          <p className="max-w-3xl">{PRIVACY_NOTICE}</p>
          <p>© {new Date().getFullYear()} Vyapar Connect India. Connecting Local Businesses, Empowering India&apos;s Growth.</p>
        </div>
      </footer>
    </div>
  );
}
