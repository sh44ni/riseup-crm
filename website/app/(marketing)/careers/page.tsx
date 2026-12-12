import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/shared/Icon';
import { buildMetadata } from '@/lib/seo/metadata';
import { jobs } from '@/lib/data/careers';
import { Section } from '@/components/shared/Container';
import { SectionHeading } from '@/components/shared/SectionHeading';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { COMPANY_ADDRESS } from '@/lib/utils';

export const metadata: Metadata = buildMetadata({
  title: 'Careers | Join Rise Up Roofing San Diego',
  description: 'Join the Rise Up team. We are hiring roofers, foremen, sales representatives, and project managers across San Diego County. Top pay and career growth.',
  path: '/careers',
});

export default function CareersPage() {
  return (
    <Section alternate={false} className="pt-32 sm:pt-36">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Careers' }]} />
      
      <SectionHeading
        as="h1"
        label="Join Our Crew"
        title="Careers at Rise Up Roofing"
        subtitle="We are growing fast across San Diego County and looking for master craftsmen and project leaders who take pride in their work. Top industry compensation, growth, and a team that feels like family."
      />

      <div className="flex justify-center -mt-4 mb-10">
        <div className="inline-flex items-center gap-2 glass-chip px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-secondary)] border border-slate-200/80">
          <Icon name="map-pin" className="w-3.5 h-3.5 text-brand-blue shrink-0" />
          <span>Oceanside Office: {COMPANY_ADDRESS}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
        {jobs.map((job) => (
          <Link key={job.slug} href={`/careers/${job.slug}`} className="group flex">
            <div className="glass-card-interactive rounded-2xl p-6 sm:p-7 flex flex-col justify-between w-full border border-slate-200/80 hover:border-brand-blue/40 transition-all duration-300">
              <div>
                <div className="flex items-start justify-between gap-4 mb-3">
                  <h3 className="text-lg font-bold text-[var(--text-primary)] group-hover:text-brand-blue transition-colors">
                    {job.title}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200">
                    {job.employmentType.replace('-', ' ')}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)] mb-4">
                  <span className="flex items-center gap-1.5 glass-chip px-2.5 py-1 rounded-lg">
                    <Icon name="briefcase" className="w-3.5 h-3.5 text-brand-blue" />
                    {job.department}
                  </span>
                  <span className="flex items-center gap-1.5 glass-chip px-2.5 py-1 rounded-lg">
                    <Icon name="map-pin" className="w-3.5 h-3.5 text-brand-blue" />
                    {job.department === 'Office' ? 'Oceanside, CA' : 'Oceanside & San Diego County, CA'}
                  </span>
                  <span className="flex items-center gap-1.5 glass-chip px-2.5 py-1 rounded-lg">
                    <Icon name="clock" className="w-3.5 h-3.5 text-brand-blue" />
                    {job.employmentType}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mb-6 leading-relaxed">
                  {job.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-brand-blue group-hover:text-[#1C88DD] transition-colors">
                <span>View Responsibilities &amp; Apply</span>
                <Icon name="arrow-right" className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Why Build Your Career with Rise Up */}
      <div className="mt-16 sm:mt-20 border-t border-slate-200/80 pt-12 max-w-5xl mx-auto">
        <div className="text-center sm:text-left mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-brand-blue">
            Our Culture &amp; Values
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1.5 tracking-tight">
            Why Build Your Career at Rise Up Roofing &amp; Construction
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          <div className="glass-card-interactive rounded-2xl p-6 border border-slate-200/80 space-y-2.5">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Consistent Year-Round Projects
            </h3>
            <p>
              Unlike seasonal roofing operations, our strong pipeline of residential replacements, commercial maintenance, and solar detach-reset projects across San Diego County keeps our crews working steadily all 12 months without seasonal layoffs.
            </p>
          </div>

          <div className="glass-card-interactive rounded-2xl p-6 border border-slate-200/80 space-y-2.5">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Safety-First Jobsite Culture
            </h3>
            <p>
              We invest heavily in OSHA safety compliance, modern fall-arrest equipment, top-tier power tools, and dedicated staging. We ensure every technician and apprentice returns home safely every single day.
            </p>
          </div>

          <div className="glass-card-interactive rounded-2xl p-6 border border-slate-200/80 space-y-2.5">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Defined Advancement Pathways
            </h3>
            <p>
              We promote from within. Whether starting as an apprentice installer, canvasser, or sales representative, we sponsor manufacturer certifications and trade licensing to guide your progression into leadership and project management.
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}
