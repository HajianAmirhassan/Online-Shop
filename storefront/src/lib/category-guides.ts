import { t } from './i18n/texts';

/** Buying advice for the catalog categories that ship with the project. Admin-written guides take precedence. */
export function defaultCategoryGuide(slug: string): string {
  switch (slug) {
    case 'chandeliers':
    case 'pendant-chandeliers':
      return t('shop.guide-chandeliers');
    case 'lamps':
    case 'led-bulbs':
    case 'candle-bulbs':
      return t('shop.guide-lamps');
    case 'wall-lights':
      return t('shop.guide-wall-lights');
    default:
      return '';
  }
}
