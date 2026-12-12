export const PANTHER_CONFIG = {
  brandName: 'RiseUp Panther v1.0',
  subtitle: 'San Diego Roofing Expert',
  modelId: 'claude-sonnet-5-5',
  anthropicVersion: '2026-10-21',
  avatar: {
    webp128: '/img/panther/panther-professional-128.webp',
    webp256: '/img/panther/panther-professional-256.webp',
    avif128: '/img/panther/panther-professional-128.avif',
    avif256: '/img/panther/panther-professional-256.avif',
    alt: 'RiseUp Panther in a professional pose with a Rise Up logo on his white hard hat',
  },
  poweredBy: {
    label: 'Powered by Projekts',
    href: 'https://projektsvision.com/?utm_source=riseuprac.com&utm_medium=chatbot_widget&utm_campaign=riseup_panther_v1&utm_content=powered_by_footer',
  },
  starterChips: [
    {
      id: 'ballpark',
      label: 'Get a ballpark quote',
      prompt: 'Can I get a ballpark roof quote for my ZIP code?',
      opensFilePicker: false,
    },
    {
      id: 'leak',
      label: 'Active roof leak help',
      prompt: 'I have an active roof leak right now. What should I do?',
      opensFilePicker: false,
    },
    {
      id: 'photo',
      label: 'Share a roof photo',
      prompt: 'Can you help me understand this roof photo?',
      opensFilePicker: true,
    },
  ] as const,
} as const;
