const version = '20261203';

export const BRAND_ASSETS = {
  logo: `/logo.svg?v=${version}`,
  whiteLogo: `/logo-white.svg?v=${version}`,
  favicon: `/favicon.svg?v=${version}`,
  appleIcon: `/apple-touch-icon.png?v=${version}`,
} as const;

export const PROJEKTS_CREDITS = {
  footer: 'https://projektsvision.com/?utm_source=riseuprac.com&utm_medium=website_footer&utm_campaign=powered_by&utm_content=footer_credit',
  mobileNavigation: 'https://projektsvision.com/?utm_source=riseuprac.com&utm_medium=mobile_navigation&utm_campaign=powered_by&utm_content=menu_footer',
} as const;
