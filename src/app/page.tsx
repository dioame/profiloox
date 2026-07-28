'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Wifi,
  WifiOff,
  UserRoundSearch,
  SlidersHorizontal,
  ShieldCheck,
  RefreshCw,
  Smartphone,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

const FEATURES = [
  {
    icon: WifiOff,
    accent: 'feature-offline',
    title: 'Offline when you need it',
    body: 'Encode beneficiary profiles in the field with no signal. Every entry stays on the device until you reconnect.',
  },
  {
    icon: Wifi,
    accent: 'feature-online',
    title: 'Online when you are ready',
    body: 'Send waiting records to the cloud server in one action. Analytics and shared totals update as soon as you sync.',
  },
  {
    icon: UserRoundSearch,
    accent: 'feature-profile',
    title: 'Built for profiling',
    body: 'Capture identity, household, and program details in a structured survey flow designed for field teams.',
  },
  {
    icon: SlidersHorizontal,
    accent: 'feature-flex',
    title: 'Flexible — the X factor',
    body: 'Add or remove fields as your program changes. Templates adapt to what each deployment actually needs.',
  },
] as const;

const STEPS = [
  {
    step: '01',
    title: 'Shape your form',
    body: 'Configure fields in Settings — add what your program requires, hide what it does not.',
  },
  {
    step: '02',
    title: 'Encode anywhere',
    body: 'Run surveys on desktop or mobile. Work continues even when the network drops.',
  },
  {
    step: '03',
    title: 'Sync & analyze',
    body: 'Push records to the cloud server, then review progress on the analytics dashboard.',
  },
] as const;

const PILLARS = [
  'Device-first storage until sync',
  'Dynamic survey templates',
  'Cloud server reconciliation',
  'Field-ready mobile encode',
] as const;

export default function LandingPage() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className={`landing ${visible ? 'landing-visible' : ''}`}>
      <section className="landing-hero">
        <div className="landing-hero-bg" aria-hidden="true" />
        <div className="landing-hero-inner">
          <div className="landing-brand-block">
            <Image
              src="/profiloo.png"
              alt="profiloox"
              width={280}
              height={160}
              priority
              className="landing-logo"
            />
            <p className="landing-org">RICTMS Profilox — DSWD Caraga</p>
          </div>
          <h1 className="landing-headline">
            Beneficiary profiling that works offline and online
          </h1>
          <p className="landing-lede">
            RICTMS Profilox by DSWD Caraga helps field teams collect flexible survey data without
            waiting on connectivity — then syncs cleanly when you are back online.
          </p>
          <div className="landing-cta-row">
            <Link href="/login" className="btn btn-primary landing-cta-primary">
              Admin sign-in
              <ArrowRight size={16} />
            </Link>
            <a href="#capabilities" className="btn btn-secondary landing-cta-secondary">
              See capabilities
            </a>
          </div>
        </div>
      </section>

      <section className="landing-section" id="capabilities">
        <div className="landing-section-inner">
          <p className="landing-eyebrow">Capabilities</p>
          <h2 className="landing-section-title">Offline. Online. Profiling. Flexible.</h2>
          <p className="landing-section-copy">
            Four pillars that keep program intake accurate in the field and accountable at the office.
          </p>
          <div className="landing-feature-grid">
            {FEATURES.map(({ icon: Icon, accent, title, body }) => (
              <article key={title} className={`landing-feature ${accent}`}>
                <div className="landing-feature-icon">
                  <Icon size={22} />
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section landing-section-alt" id="how">
        <div className="landing-section-inner">
          <p className="landing-eyebrow">How it works</p>
          <h2 className="landing-section-title">From field encode to central insight</h2>
          <p className="landing-section-copy">
            A simple loop your team can trust — configure once, collect everywhere, sync on demand.
          </p>
          <ol className="landing-steps">
            {STEPS.map((item) => (
              <li key={item.step} className="landing-step">
                <span className="landing-step-num">{item.step}</span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="landing-section" id="why">
        <div className="landing-section-inner landing-split">
          <div>
            <p className="landing-eyebrow">Why profiloox</p>
            <h2 className="landing-section-title">Professional profiling without the friction</h2>
            <p className="landing-section-copy landing-section-copy-left">
              Programs change. Connectivity does not always cooperate. profiloox is built so your
              forms can stretch with policy updates while your enumerators keep working — then
              everything lands in one place for review.
            </p>
            <ul className="landing-pillars">
              {PILLARS.map((item) => (
                <li key={item}>
                  <CheckCircle2 size={16} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="landing-highlight-panel">
            <div className="landing-highlight-row">
              <ShieldCheck size={18} />
              <div>
                <strong>Stay productive offline</strong>
                <span>Records remain on the device until you choose to send them.</span>
              </div>
            </div>
            <div className="landing-highlight-row">
              <RefreshCw size={18} />
              <div>
                <strong>Sync with intent</strong>
                <span>Push pending entries when you have a stable connection.</span>
              </div>
            </div>
            <div className="landing-highlight-row">
              <Smartphone size={18} />
              <div>
                <strong>Encode on mobile</strong>
                <span>A focused encode view for tablets and phones in the field.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-cta-band">
        <div className="landing-section-inner landing-cta-band-inner">
          <h2>Ready to profile with confidence?</h2>
          <p>Open the analytics dashboard or jump straight into a new survey.</p>
          <div className="landing-cta-row">
            <Link href="/login" className="btn btn-primary landing-cta-primary">
              Go to admin sign-in
              <ArrowRight size={16} />
            </Link>
            <a href="#how" className="btn btn-secondary landing-cta-secondary">
              How it works
            </a>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-section-inner landing-footer-inner">
          <Image src="/profiloo.png" alt="profiloox" width={120} height={68} className="landing-footer-logo" />
          <p>RICTMS Profilox — DSWD Caraga</p>
          <p>profiloox — offline &amp; online beneficiary profiling</p>
        </div>
      </footer>
    </div>
  );
}
