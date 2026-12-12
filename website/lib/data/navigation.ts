/* ─── Architectural Spec Mega-Menu Columns ─── */
export const SERVICES_MEGA_MENU = [
  {
    category: 'Roofing, Repairs & Certifications',
    href: '/services/roof-replacement',
    description: 'CRC R908 tear-offs, Duration® shingles, tile relays & claims',
    items: [
      { label: 'Roof Replacement & Installation', href: '/services/roof-replacement' },
      { label: 'Owens Corning Shingle Roofing', href: '/services/shingle-roofing' },
      { label: 'Clay & Concrete Tile Relay', href: '/services/tile-roofing' },
      { label: 'Standing Seam Metal Roofing', href: '/services/metal-roofing' },
      { label: 'General & Emergency Leak Repair', href: '/services/roof-repair' },
      { label: 'Storm Damage & Insurance Claims', href: '/services/storm-damage-roof-repair' },
      { label: 'Roof Maintenance & Cleaning', href: '/services/roof-maintenance-cleaning' },
      { label: 'Escrow Roof Certification', href: '/services/roof-certification' },
    ],
  },
  {
    category: 'Commercial & Solar Systems',
    href: '/services/commercial-roofing',
    description: '60-mil TPO, Powerwall 3 batteries & UL 2703 solar resets',
    items: [
      { label: 'Solar Panel Detach & Reset', href: '/services/solar-detach-reset' },
      { label: 'Solar Battery Storage (Powerwall)', href: '/services/solar-battery-storage' },
      { label: 'Solar Roofing & Integration', href: '/services/solar-roofing' },
      { label: 'Commercial Flat & TPO Roofs', href: '/services/commercial-roofing' },
      { label: 'High-Solids Silicone Coatings', href: '/services/roof-coating' },
      { label: 'Modified Bitumen & BUR', href: '/services/modified-bitumen' },
      { label: 'Industrial & Warehouse Roofs', href: '/services/industrial-roofing' },
      { label: 'Commercial Infrared Audits', href: '/services/commercial-roof-inspection' },
    ],
  },
  {
    category: 'Gutters, Exterior & Remodeling',
    href: '/services/construction',
    description: 'Rain gutters, dry-rot carpentry, patios, garages & interiors',
    items: [
      { label: 'Rain Gutters & Downspouts', href: '/services/gutters' },
      { label: 'Fascia, Soffit & Dry Rot Repair', href: '/services/fascia-soffit-dry-rot-repair' },
      { label: 'Stucco Repair & Texture Match', href: '/services/stucco-repair' },
      { label: 'Siding Installation & Repair', href: '/services/siding-repair' },
      { label: 'Patio Covers & Pergolas', href: '/services/patio-covers-pergolas' },
      { label: 'Custom Trex & View Decks', href: '/services/deck-builder' },
      { label: 'Garage Conversions & ADUs', href: '/services/garage-conversions' },
      { label: 'Kitchen & Accessible Bathrooms', href: '/services/bathroom-remodeling' },
    ],
  },
];

export const SERVICES_NAV = SERVICES_MEGA_MENU.flatMap((col) => col.items);

/* ─── Service Area Cities ─── */
export const TOP_CITIES = [
  { name: 'San Diego', slug: 'san-diego' },
  { name: 'Oceanside', slug: 'oceanside' },
  { name: 'Carlsbad', slug: 'carlsbad' },
  { name: 'Encinitas', slug: 'encinitas' },
  { name: 'Escondido', slug: 'escondido' },
  { name: 'Orange County', slug: 'orange-county' },
  { name: 'Irvine', slug: 'irvine' },
  { name: 'San Clemente', slug: 'san-clemente' },
  { name: 'Mission Viejo', slug: 'mission-viejo' },
  { name: 'Anaheim', slug: 'anaheim' },
  { name: 'Temecula', slug: 'temecula' },
  { name: 'Murrieta', slug: 'murrieta' },
];
