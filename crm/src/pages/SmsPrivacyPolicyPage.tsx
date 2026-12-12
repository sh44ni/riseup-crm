import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  MessageSquare,
  Bell,
  HelpCircle,
  Lock,
  UserCheck,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';

export function SmsPrivacyPolicyPage() {
  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 via-sky-50/40 to-amber-50/20 flex flex-col justify-between items-center p-4 sm:p-8 relative overflow-x-hidden">
      {/* Ambient background accents */}
      <div className="fixed -top-32 -left-32 w-96 h-96 bg-sky-200/40 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed -bottom-32 -right-32 w-96 h-96 bg-amber-200/30 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed inset-0 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:24px_24px] opacity-20 pointer-events-none" />

      <div className="w-full max-w-3xl relative z-10 my-4 sm:my-8">
        {/* Top Navigation & Brand Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <Link
            to="/accept-invite"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-sky-700 bg-white/80 hover:bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs transition-all w-fit"
          >
            <ArrowLeft size={14} />
            <span>Back to Employee Sign Up</span>
          </Link>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs w-fit">
            <ShieldCheck size={14} className="text-sky-600" />
            <span>Internal CRM Policy Document</span>
          </div>
        </div>

        {/* Main Policy Card */}
        <div className="rounded-3xl bg-white/95 border border-slate-200/90 shadow-2xl p-6 sm:p-10 backdrop-blur-xl space-y-8">
          {/* Document Header */}
          <div className="border-b border-slate-200/80 pb-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <BrandLogo size="md" themeMode="light" />
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                A2P 10DLC &amp; Internal Operations Compliance
              </span>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-extrabold uppercase tracking-widest text-sky-600">
                Rise Up Roofing &amp; Construction
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Internal Employee SMS Privacy Policy
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed pt-1">
                Rise Up Roofing &amp; Construction sends SMS notifications to employees and authorized sales
                representatives who opt in to receive internal business communications through our CRM. These
                messages support lead management, timely follow-up, and daily operations. They are not customer
                marketing messages.
              </p>
            </div>
          </div>

          {/* Section 1: Consent to Receive SMS Notifications */}
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-600 flex items-center justify-center shrink-0">
                <CheckCircle2 size={17} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Consent to Receive SMS Notifications
              </h2>
            </div>

            <div className="space-y-3 text-sm text-slate-600 leading-relaxed pl-0 sm:pl-10">
              <p>
                SMS enrollment is optional. Employees may opt in during CRM registration or through the
                designated SMS notification settings by providing their mobile number and affirmatively agreeing
                to the following:
              </p>

              <blockquote className="p-4 sm:p-5 rounded-2xl bg-sky-50/70 border border-sky-200/80 text-slate-800 text-xs sm:text-sm font-medium leading-relaxed shadow-2xs space-y-3">
                <p>
                  &ldquo;By opting in, I agree to receive automated internal SMS notifications from Rise Up
                  Roofing &amp; Construction, including new lead alerts, lead assignments, follow-up reminders,
                  and urgent operational notifications. Message frequency may vary. Message and data rates may
                  apply. Reply STOP to opt out or HELP for help. My mobile information and SMS consent will not
                  be shared with third parties for promotional or marketing purposes.&rdquo;
                </p>
                <div className="pt-2 border-t border-sky-200/60 text-xs text-slate-600">
                  <span className="font-bold text-slate-700">Digital Sign-Up Disclosure: </span>
                  &ldquo;By providing your phone number, you agree to receive SMS internal operational
                  notifications from Rise Up Roofing &amp; Construction. Message frequency may vary. Standard
                  Message and Data Rates may apply. Reply STOP to opt out. Reply HELP for help. We will not
                  share mobile information with third parties for promotional or marketing purposes.&rdquo;
                </div>
              </blockquote>

              <p className="font-semibold text-slate-800">
                Providing a phone number or creating a CRM account alone does not constitute consent to receive
                SMS notifications.
              </p>
            </div>
          </section>

          {/* Section 2: Communications */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
                <Bell size={17} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">Communications</h2>
            </div>

            <div className="space-y-3 text-sm text-slate-600 leading-relaxed pl-0 sm:pl-10">
              <p>
                Messages may notify employees that a new lead has been received, a lead has been assigned to
                them, or a follow-up requires their attention. Employees should log in to the CRM to review
                client details and take appropriate action.
              </p>
              <p>
                Message frequency depends on lead activity, assignments, and notification settings. Message and
                data rates may apply.
              </p>
            </div>
          </section>

          {/* Section 3: Opting Out and Assistance */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center shrink-0">
                <HelpCircle size={17} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">Opting Out and Assistance</h2>
            </div>

            <div className="space-y-3 text-sm text-slate-600 leading-relaxed pl-0 sm:pl-10">
              <p>
                Employees may reply <strong className="font-mono font-bold text-slate-900">STOP</strong> at any
                time to opt out of future SMS notifications. A final confirmation message may be sent to
                acknowledge the request. Employees may reply{' '}
                <strong className="font-mono font-bold text-slate-900">HELP</strong> for assistance or contact
                their CRM administrator.
              </p>
              <p>
                Opting out of SMS does not remove CRM access. Employees remain responsible for reviewing
                assigned work through the CRM and other established company communication channels.
              </p>
            </div>
          </section>

          {/* Section 4: How We Use and Share Your Information */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 flex items-center justify-center shrink-0">
                <Lock size={17} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">
                How We Use and Share Your Information
              </h2>
            </div>

            <div className="space-y-3 text-sm text-slate-600 leading-relaxed pl-0 sm:pl-10">
              <p>
                We use employee mobile numbers, SMS preferences, and consent records to administer and deliver
                internal notifications.
              </p>
              <p className="font-semibold text-slate-800">
                We do not sell, rent, or share mobile information or SMS opt-in consent with third parties or
                affiliates for marketing or promotional purposes.
              </p>
              <p>
                We may share information with service providers solely as needed to operate our messaging
                program, including our CRM provider, SMS delivery platform, telecommunications carriers, and
                technical support providers. These providers may use that information only to deliver or support
                the messaging service.
              </p>
            </div>
          </section>

          {/* Section 5: Employee Responsibilities */}
          <section className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <UserCheck size={17} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">Employee Responsibilities</h2>
            </div>

            <div className="space-y-3 text-sm text-slate-600 leading-relaxed pl-0 sm:pl-10">
              <p>
                Employees must provide an accurate mobile number and notify the CRM administrator if it changes
                or is reassigned. Employees must protect confidential company and client information and must
                not forward internal notifications to unauthorized individuals.
              </p>
            </div>
          </section>

          {/* Footer Summary Box */}
          <div className="mt-6 pt-6 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <MessageSquare size={15} className="text-sky-600 shrink-0" />
              <span>
                Questions regarding internal SMS notifications? Contact your Rise Up Roofing CRM Administrator.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/accept-invite"
                className="font-bold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1"
              >
                <span>Employee Sign Up</span>
                <ExternalLink size={12} />
              </Link>
              <span className="text-slate-300">|</span>
              <Link to="/login" className="font-bold text-slate-700 hover:text-slate-900">
                CRM Sign In
              </Link>
            </div>
          </div>
        </div>

        <div className="text-center mt-8 text-xs font-semibold text-slate-500">
          &copy; {new Date().getFullYear()} Rise Up Roofing &amp; Construction. All rights reserved.
        </div>
      </div>
    </div>
  );
}


