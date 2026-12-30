import type { IconName } from '../icons';
import { optionalLink } from './link-model';
import type { SiteSchedule } from '../site-schedule';
import type { HomeStyle } from '../home-layout';
import type { HomeBlockPayload, HomePayload, LinkEntity } from './site-types';

/** The icons the API accepts for a feature (SiteValues.Icons); the storefront has more, for its own use. */
export const FEATURE_ICONS: readonly IconName[] = [
  'search', 'cart', 'user', 'menu', 'x', 'heart', 'star', 'check', 'alert', 'info', 'trash', 'plus',
  'compare', 'minus', 'filter', 'home', 'phone', 'mail', 'truck', 'refresh', 'package', 'image', 'moon', 'sun',
];

/**
 * Pure model of the home page editor: the editor works on string-typed state (a text input is never `null`), converted
 * from and to the API payload at the edges. Limits mirror the server's validation (docs/10 §5); the server stays the
 * authority, these only keep the editor usable.
 */

export const BLOCK_TYPES = ['hero', 'categoryTiles', 'productRow', 'text', 'banner', 'features', 'blogPosts'] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const HOME_LIMITS = {
  blocks: 22,
  slides: { min: 1, max: 8 },
  tiles: { min: 2, max: 12 },
  handpicked: { min: 1, max: 12 },
  rowLimit: { min: 4, max: 12 },
  title: 80,
  slideText: 200,
  linkLabel: 30,
  alt: 150,
  rowTitle: 60,
  tileLabel: 40,
  textBody: 3000,
  features: { min: 2, max: 8 },
  featureTitle: 40,
  featureText: 120,
  blogPostsCount: { min: 2, max: 8 },
} as const;

export const AUTOPLAY_OPTIONS = [0, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const HERO_OVERLAYS = ['none', 'light', 'strong'] as const;
export type HeroOverlay = (typeof HERO_OVERLAYS)[number];
export const HERO_TRANSITIONS = ['fade', 'slide', 'zoom'] as const;
export type HeroTransition = (typeof HERO_TRANSITIONS)[number];
export const ROW_SOURCES = ['newest', 'bestSelling', 'discounted', 'category', 'handpicked'] as const;
export type RowSource = (typeof ROW_SOURCES)[number];
export const ROW_LAYOUTS = ['auto', 'slider', 'grid'] as const;
export type RowLayout = (typeof ROW_LAYOUTS)[number];
export const BANNER_HEIGHTS = ['sm', 'md', 'lg'] as const;
export type BannerHeight = (typeof BANNER_HEIGHTS)[number];
export const ROW_LIMIT_OPTIONS = Array.from({ length: HOME_LIMITS.rowLimit.max - HOME_LIMITS.rowLimit.min + 1 }, (_, i) => HOME_LIMITS.rowLimit.min + i);

export interface SlideState {
  mediaId: number | null;
  mobileMediaId: number | null;
  alt: string;
  title: string;
  text: string;
  linkLabel: string;
  link: string;
  entity: LinkEntity | null;
  overlay: HeroOverlay;
}
export interface HeroState {
  autoplaySeconds: number;
  transition: HeroTransition;
  /** Fill the hero up to `maxSlides` from the catalog when fewer than two slides are set up here. */
  autoFill: boolean;
  maxSlides: number;
  slides: SlideState[];
}
export interface TileState {
  key: string;
  categoryId: number;
  label: string;
  mediaId: number | null;
}
export interface CategoryTilesState {
  title: string;
  items: TileState[];
}
export interface ProductRowState extends SiteSchedule {
  title: string;
  source: RowSource;
  categoryId: number | null;
  productIds: number[];
  limit: number;
  layout: RowLayout;
  requireImage: boolean;
  link: string;
  entity: LinkEntity | null;
}
export interface TextState {
  heading: string;
  body: string;
}
export interface BannerState extends SiteSchedule {
  mediaId: number | null;
  useDefaultImage: boolean;
  alt: string;
  title: string;
  text: string;
  linkLabel: string;
  link: string;
  entity: LinkEntity | null;
  height: BannerHeight;
}
export interface FeatureItemState {
  icon: IconName;
  title: string;
  text: string;
}
export interface FeaturesState {
  items: FeatureItemState[];
}
export interface BlogPostsState {
  count: number;
  title: string;
}

interface BlockBase {
  id: string;
  enabled: boolean;
}
export type BlockState =
  | (BlockBase & { type: 'hero'; data: HeroState })
  | (BlockBase & { type: 'categoryTiles'; data: CategoryTilesState })
  | (BlockBase & { type: 'productRow'; data: ProductRowState })
  | (BlockBase & { type: 'text'; data: TextState })
  | (BlockBase & { type: 'banner'; data: BannerState })
  | (BlockBase & { type: 'features'; data: FeaturesState })
  | (BlockBase & { type: 'blogPosts'; data: BlogPostsState });

export const newSlide = (): SlideState => ({ mediaId: null, mobileMediaId: null, alt: '', title: '', text: '', linkLabel: '', link: '', entity: null, overlay: 'strong' });

export function newBlock(type: BlockType, id: string): BlockState {
  switch (type) {
    case 'hero':
      // A new hero rotates by default; the editor can switch it off (0) like any other autoplay value.
      return { id, type, enabled: true, data: { autoplaySeconds: 6, transition: 'fade', autoFill: true, maxSlides: 4, slides: [newSlide()] } };
    case 'categoryTiles':
      return { id, type, enabled: true, data: { title: '', items: [] } };
    case 'productRow':
      return { id, type, enabled: true, data: { title: '', source: 'newest', categoryId: null, productIds: [], limit: 8, layout: 'auto', requireImage: false, link: '', entity: null } };
    case 'text':
      return { id, type, enabled: true, data: { heading: '', body: '' } };
    case 'banner':
      return { id, type, enabled: true, data: { mediaId: null, useDefaultImage: false, alt: '', title: '', text: '', linkLabel: '', link: '', entity: null, height: 'md' } };
    case 'features':
      return { id, type, enabled: true, data: { items: [newFeature(), newFeature()] } };
    case 'blogPosts':
      return { id, type, enabled: true, data: { count: 4, title: '' } };
  }
}

export const newFeature = (): FeatureItemState => ({ icon: FEATURE_ICONS[0], title: '', text: '' });

/** Moves one element by `delta` positions (-1 up, +1 down); out-of-range moves return the list unchanged. */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export const removeAt = <T>(list: readonly T[], index: number): T[] => list.filter((_, i) => i !== index);

/** Inserts a copy of the element at `index` right after it. */
export const duplicateAt = <T>(list: readonly T[], index: number): T[] => [...list.slice(0, index + 1), list[index], ...list.slice(index + 1)];

export const replaceAt = <T>(list: readonly T[], index: number, value: T): T[] => list.map((item, i) => (i === index ? value : item));

export const canAddBlock = (blocks: readonly unknown[]) => blocks.length < HOME_LIMITS.blocks;

/** Number of errors under `blocks[index]` (payload paths from the API), to flag a block card and not only its fields. */
export function blockErrorCount(errors: Readonly<Record<string, string | undefined>>, index: number): number {
  const prefix = `blocks[${index}]`;
  return Object.keys(errors).filter((key) => errors[key] && (key === prefix || key.startsWith(`${prefix}.`) || key.startsWith(`${prefix}[`))).length;
}

const orNull = (value: string): string | null => (value.trim() === '' ? null : value);

/** Stored payload → editor state. Unknown block types are dropped (the server does the same). */
export function fromPayload(payload: HomePayload | null | undefined): BlockState[] {
  const blocks: BlockState[] = [];
  for (const block of payload?.blocks ?? []) {
    switch (block.type) {
      case 'hero':
        blocks.push({
          id: block.id,
          type: 'hero',
          enabled: block.enabled,
          data: {
            autoplaySeconds: block.data.autoplaySeconds,
            transition: (HERO_TRANSITIONS as readonly string[]).includes(block.data.transition) ? (block.data.transition as HeroTransition) : 'fade',
            autoFill: block.data.autoFill !== false,
            maxSlides: block.data.maxSlides >= 2 && block.data.maxSlides <= 8 ? block.data.maxSlides : 4,
            slides: block.data.slides.map((s) => ({
              mediaId: s.mediaId,
              mobileMediaId: s.mobileMediaId,
              alt: s.alt,
              title: s.title,
              text: s.text,
              linkLabel: s.linkLabel,
              link: s.link ?? '',
              entity: s.entity ?? null,
              overlay: (HERO_OVERLAYS as readonly string[]).includes(s.overlay) ? s.overlay : 'strong',
            })),
          },
        });
        break;
      case 'categoryTiles':
        blocks.push({ ...block, data: { title: block.data.title ?? '', items: block.data.items.map((i, index) => ({ key: String(index), categoryId: i.categoryId, label: i.label ?? '', mediaId: i.mediaId ?? null })) } });
        break;
      case 'productRow':
        blocks.push({ ...block, data: { ...block.data, productIds: [...block.data.productIds], requireImage: block.data.requireImage ?? false, layout: block.data.layout ?? 'auto', link: block.data.link ?? '', entity: block.data.entity ?? null } });
        break;
      case 'text':
        blocks.push({ id: block.id, type: 'text', enabled: block.enabled, data: { ...block.data } });
        break;
      case 'banner':
        blocks.push({ ...block, data: { ...block.data, mediaId: block.data.mediaId || null, useDefaultImage: block.data.useDefaultImage ?? false, title: block.data.title ?? '', text: block.data.text ?? '', linkLabel: block.data.linkLabel ?? '', link: block.data.link ?? '', entity: block.data.entity ?? null } });
        break;
      case 'features':
        blocks.push({
          id: block.id,
          type: 'features',
          enabled: block.enabled,
          data: { items: block.data.items.map((i) => ({ icon: (FEATURE_ICONS as readonly string[]).includes(i.icon) ? (i.icon as IconName) : FEATURE_ICONS[0], title: i.title, text: i.text })) },
        });
        break;
      case 'blogPosts':
        blocks.push({ ...block, data: { count: block.data.count, title: block.data.title ?? '' } });
        break;
    }
  }
  return blocks;
}

/** Editor state → payload for `PUT /admin/site/home/draft`. Empty optional links and labels become `null`. */
export function toPayload(blocks: readonly BlockState[], style?: HomeStyle): HomePayload {
  return {
    layoutVersion: 1,
    ...(style ? { style } : {}),
    blocks: blocks.map((block): HomeBlockPayload => {
      switch (block.type) {
        case 'hero':
          return {
            id: block.id,
            type: 'hero',
            enabled: block.enabled,
            data: {
              autoplaySeconds: block.data.autoplaySeconds,
              transition: block.data.transition,
              autoFill: block.data.autoFill,
              maxSlides: block.data.maxSlides,
              slides: block.data.slides.map((s) => ({ ...s, ...optionalLink({ link: s.link, entity: s.entity }) })),
            },
          };
        case 'categoryTiles':
          return { ...block, data: { ...(block.data.title ? { title: block.data.title } : {}), items: block.data.items.map((i) => ({ categoryId: i.categoryId, label: orNull(i.label), ...(i.mediaId ? { mediaId: i.mediaId } : {}) })) } };
        case 'productRow': {
          const { requireImage, layout, link, entity, startsAt, endsAt, ...row } = block.data;
          return { ...block, data: { ...row, ...(requireImage ? { requireImage } : {}), ...(layout !== 'auto' ? { layout } : {}), ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}), ...(link || entity ? optionalLink({ link, entity }) : {}) } };
        }
        case 'text':
          return { id: block.id, type: 'text', enabled: block.enabled, data: { ...block.data } };
        case 'banner':
          // No image yet: 0 is never a media id, so the server answers with the error under `…data.mediaId`.
          return {
            id: block.id, type: 'banner', enabled: block.enabled,
            data: {
              mediaId: block.data.mediaId ?? 0, alt: block.data.alt, height: block.data.height,
              ...(block.data.useDefaultImage ? { useDefaultImage: true } : {}),
              ...optionalLink({ link: block.data.link, entity: block.data.entity }),
              ...(block.data.title ? { title: block.data.title } : {}),
              ...(block.data.text ? { text: block.data.text } : {}),
              ...(block.data.linkLabel ? { linkLabel: block.data.linkLabel } : {}),
              ...(block.data.startsAt ? { startsAt: block.data.startsAt } : {}),
              ...(block.data.endsAt ? { endsAt: block.data.endsAt } : {}),
            },
          };
        case 'features':
          return { id: block.id, type: 'features', enabled: block.enabled, data: { items: block.data.items } };
        case 'blogPosts':
          return { ...block, data: { count: block.data.count, ...(block.data.title ? { title: block.data.title } : {}) } };
      }
    }),
  };
}

/** What the Server Action reads: the one hidden `payload` field; anything that is not a block list is rejected. */
export function parsePayloadField(raw: unknown): HomePayload {
  try {
    const value = JSON.parse(String(raw ?? '')) as { blocks?: unknown };
    if (value && Array.isArray(value.blocks)) return value as HomePayload;
  } catch {
    // falls through to the empty payload: the API answers with its own validation message
  }
  return { blocks: [] };
}
