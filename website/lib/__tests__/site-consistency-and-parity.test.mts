import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href, ctx);
    }
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && ctx.parentURL) {
      const candidate = new URL(`${specifier}.ts`, ctx.parentURL);
      if (fs.existsSync(candidate)) {
        return next(candidate.href, ctx);
      }
    }
    return next(specifier, ctx);
  },
});

const { services, getAllServiceSlugs } = await import('../data/services.ts');
const { WAVE_ROOFING_SOLAR_SERVICES } = await import('../data/services-wave-roofing-solar.ts');
const { WAVE_CONSTRUCTION_SERVICES } = await import('../data/services-wave-construction.ts');
const {
  serviceAreas,
  REGIONAL_SERVICE_AREAS,
  SERVED_CITY_COUNT,
  getAllServiceAreaSlugs,
} = await import('../data/serviceAreas.ts');
const { projects } = await import('../data/projects.ts');

const ROOT_DIR = fileURLToPath(new URL('../..', import.meta.url));

function countServiceWords(s: (typeof services)[number]): number {
  const parts = [
    s.name,
    s.shortDescription,
    s.highlightBadge || '',
    s.warranty || '',
    ...(s.keyMaterials || []),
    ...(s.includes || []),
    ...(s.processSteps || []).map((p) => `${p.title} ${p.description}`),
    ...(s.materialSpecs || []).map((m) => `${m.name} ${m.spec} ${m.highlight || ''}`),
    s.detailedOverview
      ? [
          s.detailedOverview.heading,
          s.detailedOverview.subheading || '',
          ...(s.detailedOverview.paragraphs || []),
          ...(s.detailedOverview.highlights || []).map((h) => `${h.title} ${h.description}`),
        ].join(' ')
      : '',
    s.investmentRange ? `${s.investmentRange.low} ${s.investmentRange.high} ${s.investmentRange.note || ''}` : '',
    ...(s.faqs || []).map((f) => `${f.question} ${f.answer}`),
  ];
  return parts.join(' ').trim().split(/\s+/).filter(Boolean).length;
}

test('all 35 service pages including 14 new pages and canonical /services/gutters meet strict content and image parity', () => {
  const requiredSlugs = [
    'roof-replacement',
    'shingle-roofing',
    'storm-damage-roof-repair',
    'roof-maintenance-cleaning',
    'roof-certification',
    'solar-detach-reset',
    'solar-battery-storage',
    'garage-conversions',
    'patio-covers-pergolas',
    'stucco-repair',
    'fascia-soffit-dry-rot-repair',
    'siding-repair',
    'kitchen-remodeling',
    'bathroom-remodeling',
    'gutters',
  ];

  const allSlugs = new Set(getAllServiceSlugs());
  assert.equal(services.length, 35);
  assert.equal(allSlugs.size, 35);
  for (const slug of requiredSlugs) {
    assert.ok(allSlugs.has(slug), `Missing service slug "${slug}"`);
  }

  const validProjects = new Set(projects.map((p) => p.slug));
  const waveSlugs = new Set([
    ...WAVE_ROOFING_SOLAR_SERVICES.map((s) => s.slug),
    ...WAVE_CONSTRUCTION_SERVICES.map((s) => s.slug),
    'gutters',
  ]);

  for (const service of services) {
    const relImg = service.heroImage.replace(/^\//, '');
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'public', relImg)),
      `Hero image missing on disk for ${service.slug}: public/${relImg}`,
    );

    for (const pSlug of service.relatedProjectSlugs) {
      assert.ok(validProjects.has(pSlug), `Invalid project slug "${pSlug}" in ${service.slug}`);
    }

    if (waveSlugs.has(service.slug)) {
      const wc = countServiceWords(service);
      assert.ok(wc >= 900 && wc <= 1150, `Word count for ${service.slug} out of parity range: ${wc}`);
      assert.equal(service.includes.length, 8, `${service.slug} must have 8 includes`);
      assert.equal(service.processSteps.length, 5, `${service.slug} must have 5 processSteps`);
      assert.equal(service.materialSpecs?.length, 4, `${service.slug} must have 4 materialSpecs`);
      assert.equal(service.detailedOverview?.paragraphs.length, 3, `${service.slug} must have 3 overview paragraphs`);
      assert.equal(service.detailedOverview?.highlights?.length, 4, `${service.slug} must have 4 overview highlights`);
      assert.ok(service.faqs.length >= 5, `${service.slug} must have >= 5 FAQs`);
      assert.ok(service.relatedProjectSlugs.length >= 2, `${service.slug} must feature >= 2 projects`);
    }
  }

  const solarReset = services.find((s) => s.slug === 'solar-detach-reset');
  assert.equal(solarReset?.relatedProjectSlugs[0], 'carlsbad-solar-detach-reset');

  const patio = services.find((s) => s.slug === 'patio-covers-pergolas');
  assert.equal(patio?.relatedProjectSlugs[0], 'sd-patio-cover');
});

test('Orange County hub + 4 cities, Riverside County region, and unified city count = 42', () => {
  assert.equal(SERVED_CITY_COUNT, 42);
  const slugs = new Set(getAllServiceAreaSlugs());
  for (const s of ['orange-county', 'irvine', 'san-clemente', 'mission-viejo', 'anaheim', 'temecula', 'murrieta']) {
    assert.ok(slugs.has(s), `Missing service area slug "${s}"`);
  }

  const ocRegion = REGIONAL_SERVICE_AREAS.find((r) => r.name === 'Orange County');
  const rcRegion = REGIONAL_SERVICE_AREAS.find((r) => r.name === 'Riverside County');
  assert.ok(ocRegion, 'REGIONAL_SERVICE_AREAS must include Orange County');
  assert.ok(rcRegion, 'REGIONAL_SERVICE_AREAS must include Riverside County');
  assert.deepEqual(rcRegion?.slugs, ['temecula', 'murrieta']);
  assert.equal(
    REGIONAL_SERVICE_AREAS.some((r) => /south riverside adjacent/i.test(r.name)),
    false,
  );
  assert.equal(serviceAreas.length, 43);
});

test('every service slug is linked in Footer Capabilities, ServicesOverview, Services grid, and ContactForm', () => {
  const footerSrc = fs.readFileSync(path.join(ROOT_DIR, 'components', 'layout', 'Footer.tsx'), 'utf8');
  const overviewSrc = fs.readFileSync(path.join(ROOT_DIR, 'components', 'home', 'ServicesOverview.tsx'), 'utf8');
  const servicesPageSrc = fs.readFileSync(path.join(ROOT_DIR, 'app', '(marketing)', 'services', 'page.tsx'), 'utf8');
  const contactFormSrc = fs.readFileSync(path.join(ROOT_DIR, 'components', 'marketing', 'ContactForm.tsx'), 'utf8');

  for (const slug of getAllServiceSlugs()) {
    assert.ok(footerSrc.includes(`/services/${slug}`), `Footer.tsx missing /services/${slug}`);
    assert.ok(servicesPageSrc.includes(`'${slug}'`), `services/page.tsx group list missing '${slug}'`);
  }
  assert.ok(overviewSrc.includes('services.map('), 'ServicesOverview must map directly from services');
  assert.ok(contactFormSrc.includes('services.map('), 'ContactForm must map options directly from services');
});

test('zero stale inconsistency markers remain across codebase', () => {
  const filesToCheck = [
    'lib/data/services.ts',
    'lib/data/services-wave-roofing-solar.ts',
    'lib/data/services-wave-construction.ts',
    'lib/data/serviceAreas.ts',
    'lib/panther/prompt.ts',
    'lib/panther/tools.ts',
    'components/home/ServicesOverview.tsx',
    'components/home/LocalProofSection.tsx',
    'components/home/LazyServiceMap.tsx',
    'components/layout/Header.tsx',
    'components/layout/Footer.tsx',
    'components/layout/MobileNav.tsx',
    'app/(marketing)/services/[slug]/page.tsx',
    'app/(marketing)/service-area/[city]/page.tsx',
    'public/llms.txt',
  ];

  const forbiddenPatterns = [
    /\$350\s+to\s+\$1,800/i,
    /\b1\s+and\s+3\s+business\s+days\b/i,
    /\b60-Min North County\b/i,
    /\bNO Orange County\b/i,
    /\bAll 32\b/i,
    /\b32 Served\b/i,
    /\b30\+ Service Areas\b/i,
    /\b22\+ San Diego\b/i,
    /\b22\+ southern\b/i,
    /\bAll 16 Services\b/i,
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    for (const pat of forbiddenPatterns) {
      assert.doesNotMatch(content, pat, `Stale pattern ${pat} found in ${rel}`);
    }
  }
});
