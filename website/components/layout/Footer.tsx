import Link from 'next/link';
import { BRAND_ASSETS, PROJEKTS_CREDITS } from '@/lib/branding';
import { Icon, GoogleIcon, YelpIcon } from '@/components/shared/Icon';
import {
  PHONE_HREF,
  PHONE_NUMBER,
  COMPANY_NAME,
  COMPANY_ADDRESS,
  LICENSE_NUMBER,
  GOOGLE_REVIEWS_URL,
  YELP_REVIEWS_URL,
} from '@/lib/utils';
import { Container } from '@/components/shared/Container';
import { SERVED_CITY_COUNT } from '@/lib/data/serviceAreas';
import type { ReviewStats } from '@/lib/reviews-server';

const ROOFING_SOLAR_SCOPES = [
  { label: 'Roof Replacement & Installation', href: '/services/roof-replacement' },
  { label: 'Residential Roofing Systems', href: '/services/residential' },
  { label: 'Owens Corning Shingle Roofing', href: '/services/shingle-roofing' },
  { label: 'Clay & Concrete Tile Relay', href: '/services/tile-roofing' },
  { label: 'Tile Underlayment Replacement', href: '/services/tile-roof-underlayment-replacement' },
  { label: 'Spanish Clay & Mission Tile', href: '/services/spanish-tile-roofing' },
  { label: 'Standing Seam Metal Roofing', href: '/services/metal-roofing' },
  { label: 'Flat & Low-Slope Roofing', href: '/services/flat-roof-repair-replacement' },
  { label: 'Roof & General Leak Repair', href: '/services/roof-repair' },
  { label: '24/7 Emergency Leak Tarping', href: '/services/emergency-roof-leak-repair' },
  { label: 'Storm Damage & Insurance Claims', href: '/services/storm-damage-roof-repair' },
  { label: 'Roof Maintenance & Cleaning', href: '/services/roof-maintenance-cleaning' },
  { label: 'Drone & FLIR Roof Inspection', href: '/services/roof-inspection' },
  { label: 'Escrow Roof Certification', href: '/services/roof-certification' },
  { label: 'Solar Roofing & Integration', href: '/services/solar-roofing' },
  { label: 'Solar Panel Detach & Reset', href: '/services/solar-detach-reset' },
  { label: 'Solar Battery Storage (Powerwall)', href: '/services/solar-battery-storage' },
  { label: 'Commercial Flat & TPO', href: '/services/commercial-roofing' },
  { label: 'Commercial Infrared Audits', href: '/services/commercial-roof-inspection' },
  { label: 'Silicone Roof Coatings', href: '/services/roof-coating' },
  { label: 'Modified Bitumen & BUR', href: '/services/modified-bitumen' },
  { label: 'Industrial & Warehouse Roofing', href: '/services/industrial-roofing' },
];

const CONSTRUCTION_HUB_LINKS = [
  { label: 'Rain Gutters & Downspouts', href: '/services/gutters' },
  { label: 'Fascia, Soffit & Dry Rot Repair', href: '/services/fascia-soffit-dry-rot-repair' },
  { label: 'Stucco Repair & Texture Match', href: '/services/stucco-repair' },
  { label: 'James Hardie Siding Install', href: '/services/siding' },
  { label: 'Siding Repair & Profile Match', href: '/services/siding-repair' },
  { label: 'Patio Covers & Pergolas', href: '/services/patio-covers-pergolas' },
  { label: 'Custom Trex & View Decks', href: '/services/deck-builder' },
  { label: 'Garage Conversions & JADUs', href: '/services/garage-conversions' },
  { label: 'Permitted ADU Construction', href: '/services/adu-construction' },
  { label: 'Room & Second-Story Additions', href: '/services/home-additions' },
  { label: 'Kitchen Remodeling', href: '/services/kitchen-remodeling' },
  { label: 'Bathroom & Accessible Remodels', href: '/services/bathroom-remodeling' },
  { label: 'General Construction & Framing', href: '/services/construction' },
  { label: '$0 Down Roof Financing', href: '/roof-financing-san-diego' },
  { label: 'CRC R908 Bare-Deck Tear-Off', href: '/about/roof-tear-off-process' },
  { label: 'Engineering & Cost Guides', href: '/guides' },
  { label: 'Surveyed Project Case Studies', href: '/projects' },
];

const COMPANY_LINKS = [
  { label: 'About Rise Up', href: '/about' },
  { label: 'Verified Client Reviews', href: '/reviews' },
  { label: 'All Services Hub', href: '/services' },
  { label: 'Service Areas Hub', href: '/service-area' },
  { label: '25-Year Warranty', href: '/#reviews' },
  { label: 'Careers', href: '/careers' },
  { label: 'Contact / Free Estimate', href: '/contact' },
];

const FOOTER_NAV_SECTIONS = [
  {
    id: 'footer-nav-roofing',
    title: 'Roofing & Solar Capabilities',
    links: ROOFING_SOLAR_SCOPES,
    colClass: 'md:col-span-6 lg:col-span-4',
    listClass: 'md:grid md:grid-cols-2 md:gap-x-3 md:gap-y-1.5 md:space-y-0',
  },
  {
    id: 'footer-nav-construction',
    title: 'Construction & Remodeling Capabilities',
    links: CONSTRUCTION_HUB_LINKS,
    colClass: 'md:col-span-6 lg:col-span-3',
    listClass: 'md:grid md:grid-cols-2 md:gap-x-3 md:gap-y-1.5 md:space-y-0',
  },
  {
    id: 'footer-nav-company',
    title: 'Company',
    links: COMPANY_LINKS,
    colClass:
      'md:col-span-12 lg:col-span-2 md:pt-4 lg:pt-0 md:border-t lg:border-t-0 md:border-white/10',
    listClass: 'md:flex md:flex-wrap md:gap-x-6 md:gap-y-2 lg:block lg:space-y-2',
  },
];

const PRIORITY_SERVICE_AREAS = [
  { slug: 'oceanside', name: 'Oceanside' },
  { slug: 'carlsbad', name: 'Carlsbad' },
  { slug: 'encinitas', name: 'Encinitas' },
  { slug: 'san-diego', name: 'San Diego' },
  { slug: 'escondido', name: 'Escondido' },
  { slug: 'la-jolla', name: 'La Jolla' },
  { slug: 'orange-county', name: 'Orange County' },
  { slug: 'irvine', name: 'Irvine' },
  { slug: 'san-clemente', name: 'San Clemente' },
  { slug: 'mission-viejo', name: 'Mission Viejo' },
  { slug: 'anaheim', name: 'Anaheim' },
  { slug: 'temecula', name: 'Temecula' },
  { slug: 'murrieta', name: 'Murrieta' },
];

const OWENS_CORNING_PROFILE_URL =
  'https://www.owenscorning.com/en-us/roofing/contractors/contractor-profile/247226';

export function Footer({ stats }: { stats?: ReviewStats } = {}) {
  const googleRating = stats?.googleRating ? stats.googleRating.toFixed(1) : '5.0';
  const yelpRating = stats?.yelpRating ? stats.yelpRating.toFixed(1) : '5.0';

  return (
    <footer className="always-dark bg-[#071524] text-[#FFFFFF] border-t border-white/14">
      <Container className="pt-12 lg:pt-14">
        {/* Row 1 — Brand Lockup & Official Credential Seal Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-white/12">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-block"
              aria-label="Rise Up Roofing & Construction — Home"
            >
              <img
                src={BRAND_ASSETS.whiteLogo}
                alt={COMPANY_NAME}
                width={245}
                height={73}
                loading="lazy"
                decoding="async"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </Link>
            <p className="mt-3 text-xs sm:text-sm text-[#C8DDF0] leading-relaxed max-w-md">
              Dual-licensed C-39 Roofing &amp; Class B General Building contractor serving San Diego
              County, Orange County, and Riverside County.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/12 border border-white/14 bg-[#0B1B2B] rounded-[10px] overflow-hidden shrink-0">
            <a
              href="https://www.cslb.ca.gov/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.06] transition-colors"
            >
              <img
                src="/img/brand/cslb-80.webp"
                width={34}
                height={34}
                loading="lazy"
                decoding="async"
                alt="CSLB seal"
                className="h-8 w-8 shrink-0 rounded-[6px] bg-[#FFFFFF] p-0.5 object-contain"
              />
              <div>
                <span className="block text-xs font-extrabold text-[#FFFFFF] tabular-nums">
                  CSLB #{LICENSE_NUMBER}
                </span>
                <span className="block text-xs text-[#C8DDF0]">C-39 &amp; Class B Active</span>
              </div>
            </a>

            <a
              href={OWENS_CORNING_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.06] transition-colors"
            >
              <img
                src="/img/brand/oc-preferred-seal-136.webp"
                width={34}
                height={34}
                loading="lazy"
                decoding="async"
                alt="Owens Corning Preferred Contractor seal"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <div>
                <span className="block text-xs font-extrabold text-[#FFFFFF] tabular-nums">
                  25-Yr Warranty
                </span>
                <span className="block text-xs text-[#C8DDF0] tabular-nums">
                  OC Preferred #247226
                </span>
              </div>
            </a>

            <div className="flex items-center gap-3 px-4 py-3">
              <img
                src="/img/brand/escondido-chamber-84.webp"
                width={38}
                height={32}
                loading="lazy"
                decoding="async"
                alt="Escondido Chamber of Commerce seal"
                className="h-8 w-[38px] shrink-0 object-contain"
              />
              <div>
                <span className="block text-xs font-extrabold text-[#FFFFFF] tabular-nums">
                  Chamber #9925
                </span>
                <span className="block text-xs text-[#C8DDF0] tabular-nums">1,000+ SD Roofs</span>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2 — 12-Column Architectural Directory & Full Local SEO NAP */}
        <div className="py-10 lg:py-12 border-b border-white/12 grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Col 1: Oceanside HQ & Direct Dispatch (NAP) */}
          <div className="md:col-span-12 lg:col-span-3">
            <p className="font-[family-name:var(--font-display)] text-xs font-bold uppercase tracking-[0.05em] text-[#FFFFFF]">
              Oceanside Headquarters &amp; Dispatch
            </p>

            <address className="not-italic space-y-2.5 mt-4 text-xs sm:text-sm text-[#C8DDF0] tabular-nums">
              <p className="flex items-start gap-2.5">
                <Icon name="map-pin" className="w-4 h-4 text-[#2F9FE3] mt-0.5 shrink-0" />
                <span>{COMPANY_ADDRESS}</span>
              </p>

              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Icon name="phone" className="w-4 h-4 text-[#10B981] shrink-0" />
                <a
                  href={PHONE_HREF}
                  className="font-extrabold text-[#FFFFFF] hover:text-[#FFC700] transition-colors"
                >
                  {PHONE_NUMBER}
                </a>
                <span className="text-xs text-[#C8DDF0]">&middot; 24/7 Leak Dispatch</span>
              </p>

              <p className="flex items-center gap-2.5">
                <Icon name="mail" className="w-4 h-4 text-[#2F9FE3] shrink-0" />
                <a
                  href="mailto:info@riseuprac.com"
                  className="text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                >
                  info@riseuprac.com
                </a>
              </p>

              <p className="flex items-start gap-2.5 text-xs text-[#C8DDF0]">
                <Icon name="clock" className="w-4 h-4 text-[#2F9FE3] mt-0.5 shrink-0" />
                <span>Open 24 hours (Mon–Sun)</span>
              </p>

              <p className="flex items-center gap-2.5 text-xs font-semibold text-[#10B981]">
                <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
                <span>24/7 Emergency Storm &amp; Leak Response</span>
              </p>
            </address>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/contact"
                prefetch={false}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#C92D20] hover:opacity-95 px-4 py-2.5 font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-[0.04em] text-[#FFFFFF] transition-opacity"
              >
                <span>Get Free Estimate</span>
                <Icon name="arrow-right" className="w-3.5 h-3.5 shrink-0" />
              </Link>

              <div className="inline-flex items-center gap-1.5">
                <a
                  href={GOOGLE_REVIEWS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Google Business Profile — ${googleRating} out of 5 stars`}
                  className="w-9 h-9 rounded-[10px] border border-white/14 bg-white/[0.03] hover:bg-white/[0.10] flex items-center justify-center text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                >
                  <GoogleIcon className="w-4 h-4" />
                </a>

                <a
                  href={YELP_REVIEWS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Yelp Verified Reviews — ${yelpRating} out of 5 stars`}
                  className="w-9 h-9 rounded-[10px] border border-white/14 bg-white/[0.03] hover:bg-white/[0.10] flex items-center justify-center text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                >
                  <YelpIcon className="w-4 h-4" />
                </a>

                <a
                  href="https://www.instagram.com/riseuproofingandconstruction/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Rise Up Roofing & Construction on Instagram"
                  className="w-9 h-9 rounded-[10px] border border-white/14 bg-white/[0.03] hover:bg-white/[0.10] flex items-center justify-center text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                >
                  <Icon name="instagram" className="w-4 h-4" />
                </a>

                <a
                  href="https://www.facebook.com/profile.php?id=61551393216836"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Rise Up Roofing & Construction on Facebook"
                  className="w-9 h-9 rounded-[10px] border border-white/14 bg-white/[0.03] hover:bg-white/[0.10] flex items-center justify-center text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                >
                  <Icon name="facebook" className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>

          {/* Cols 2-4: Shared Navigation Sections (Mobile Accordions -> Desktop Columns) */}
          <div className="space-y-2 md:contents">
            {FOOTER_NAV_SECTIONS.map((section) => (
              <div
                key={section.id}
                className={`border border-white/14 rounded-[10px] bg-[#0B1B2B] md:border-0 md:rounded-none md:bg-transparent ${section.colClass}`}
              >
                <input
                  type="checkbox"
                  id={section.id}
                  className="peer sr-only md:hidden"
                  aria-label={`Toggle ${section.title}`}
                />
                <label
                  htmlFor={section.id}
                  className="flex md:hidden items-center justify-between gap-3 px-4 py-3.5 text-xs font-bold uppercase tracking-[0.05em] text-[#FFFFFF] hover:text-[#2F9FE3] peer-checked:text-[#2F9FE3] peer-checked:[&_.footer-chevron]:rotate-180 peer-checked:[&_.footer-chevron]:text-[#2F9FE3] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#2F9FE3] transition-colors cursor-pointer select-none"
                >
                  <span>{section.title}</span>
                  <Icon
                    name="chevron-down"
                    className="footer-chevron w-4 h-4 text-[#C8DDF0] shrink-0 transition-transform duration-150"
                  />
                </label>

                <p className="hidden md:block font-[family-name:var(--font-display)] text-xs font-bold uppercase tracking-[0.05em] text-[#FFFFFF]">
                  {section.title}
                </p>

                <ul
                  className={`hidden peer-checked:block px-4 pb-3.5 pt-2 space-y-2 border-t border-white/10 md:px-0 md:pb-0 md:pt-0 md:mt-4 md:border-t-0 tabular-nums ${section.listClass}`}
                >
                  {section.links.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        prefetch={false}
                        className="text-xs text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors block py-1 md:inline-block md:py-0"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Row 3 — Compact Priority Service Areas Strip */}
        <div className="py-5 border-b border-white/12">
          <div className="border border-white/14 rounded-[10px] bg-[#0B1B2B] px-4 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="inline-flex items-center gap-2 text-xs font-bold text-[#FFFFFF] tabular-nums">
                <Icon name="map-pin" className="w-4 h-4 text-[#2F9FE3] shrink-0" />
                <span>Priority Service Areas &mdash; San Diego County, Orange County &amp; Riverside County</span>
              </p>
              <Link
                href="/service-area"
                prefetch={false}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2F9FE3] hover:text-[#FFFFFF] transition-colors tabular-nums shrink-0"
              >
                <span>View All {SERVED_CITY_COUNT} Service Areas &rarr;</span>
              </Link>
            </div>

            <ul className="flex flex-wrap gap-x-2.5 gap-y-2 pt-2.5 border-t border-white/10">
              {PRIORITY_SERVICE_AREAS.map((area) => (
                <li key={area.slug}>
                  <Link
                    href={`/service-area/${area.slug}`}
                    prefetch={false}
                    className="inline-flex items-center rounded-[6px] border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] px-2.5 py-1.5 text-xs text-[#C8DDF0] hover:text-[#FFFFFF] transition-colors"
                  >
                    {area.slug === 'orange-county' ? 'Orange County Hub' : `${area.name}, CA`}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Row 4 — Legal and attribution, with clearance for the fixed chat launcher */}
        <div className="pt-6 pb-44 md:pb-24 flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-[#C8DDF0] tabular-nums">
          <p>
            &copy; {new Date().getFullYear()} {COMPANY_NAME} Inc. &middot; CA Lic #{LICENSE_NUMBER}{' '}
            (C-39 &amp; Class B)
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link href="/privacy" prefetch={false} className="hover:text-[#FFFFFF] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" prefetch={false} className="hover:text-[#FFFFFF] transition-colors">
              Terms of Service
            </Link>
            <Link href="/contact" prefetch={false} className="hover:text-[#FFFFFF] transition-colors">
              Contact
            </Link>
            <a
              href={PROJEKTS_CREDITS.footer}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/14 bg-white/[0.03] hover:bg-white/[0.10] px-2.5 py-1 text-xs font-extrabold text-[#FFFFFF] hover:text-[#2F9FE3] transition-colors"
            >
              <span>Powered by PROJEKTS</span>
              <Icon name="arrow-up-right" className="w-3.5 h-3.5 text-[#2F9FE3]" />
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
}
