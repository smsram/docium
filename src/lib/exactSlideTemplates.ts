import type {
  SlideNumberConfig,
  SlidePage,
  SlideThemeId,
} from './types';
import type { RichTemplateDefinition } from './templatesCatalog';

import electricMobilityPayload from './templatePayloads/slide-electric-mobility.json';
import evolutionAiPayload from './templatePayloads/slide-evolution-ai.json';
import nordicConcretePayload from './templatePayloads/slide-nordic-concrete.json';
import exploreWorldPayload from './templatePayloads/slide-explore-world.json';
import futureAiPayload from './templatePayloads/slide-future-ai.json';
import motionAtelierPayload from './templatePayloads/slide-motion-atelier.json';
import intoTheWildPayload from './templatePayloads/slide-into-the-wild.json';
import strategicRoadmapPayload from './templatePayloads/slide-strategic-roadmap.json';
import lastLighthousePayload from './templatePayloads/slide-last-lighthouse.json';

function cloneExactDeck(raw: unknown): {
  theme: SlideThemeId;
  aspectRatio: '16:9' | '4:3' | '16:10';
  slideNumberConfig?: SlideNumberConfig;
  slides: SlidePage[];
} {
  const rec = raw as {
    theme?: SlideThemeId;
    aspectRatio?: '16:9' | '4:3' | '16:10';
    slideNumberConfig?: SlideNumberConfig;
    slides?: SlidePage[];
  };
  return {
    theme: rec.theme || 'docium_emerald',
    aspectRatio: rec.aspectRatio || '16:9',
    slideNumberConfig: rec.slideNumberConfig ? { ...rec.slideNumberConfig } : undefined,
    slides: (rec.slides || []).map((sl) => ({
      ...sl,
      elements: (sl.elements || []).map((el) => ({
        ...el,
        animations: el.animations ? el.animations.map((a) => ({ ...a })) : undefined,
        cardData: el.cardData ? { ...el.cardData } : undefined,
      })),
    })),
  };
}

export const EXACT_SLIDE_TEMPLATES: RichTemplateDefinition[] = [
  {
    id: 'tpl-slide-electric-mobility',
    title: electricMobilityPayload.title || 'Next-Gen Electric Mobility',
    type: 'slide',
    category: 'Design',
    badge: '9 Slides • Morph',
    icon: 'Zap',
    tags: ['EV', 'Morph', 'Dark'],
    description: '9-slide dark futuristic automotive deck with wheel Morph continuity, lineup sliders, engineering specs, and studio photography.',
    previewSnippet: '9-slide animated EV showcase with Morph continuity & native vehicle photography.',
    content: 'tpl-slide-electric-mobility',
    buildSlideDeck: () => cloneExactDeck(electricMobilityPayload),
  },
  {
    id: 'tpl-slide-evolution-ai',
    title: evolutionAiPayload.title || 'The Evolution of Artificial Intelligence',
    type: 'slide',
    category: 'Engineering',
    badge: '4 Slides • Push Flow',
    icon: 'Cpu',
    tags: ['AI', 'Timeline', 'Dark'],
    description: 'Clean dark narrative deck tracing Symbolic Rules, Expert Systems, Deep Learning, and Generative AI with directional push choreography.',
    previewSnippet: '4-slide directional Push deck across Expert Systems, Deep Learning & Generative AI.',
    content: 'tpl-slide-evolution-ai',
    buildSlideDeck: () => cloneExactDeck(evolutionAiPayload),
  },
  {
    id: 'tpl-slide-nordic-concrete',
    title: nordicConcretePayload.title || 'Nordic Concrete & Light',
    type: 'slide',
    category: 'Design',
    badge: '5 Slides • Warm Editorial',
    icon: 'Compass',
    tags: ['Architecture', 'Editorial', 'Morph'],
    description: 'Warm travertine architectural monograph pairing concrete photography with Morph gallery plates, spatial depth, and crop zoom.',
    previewSnippet: '5-slide warm editorial architecture lookbook with Morph transitions & material gallery.',
    content: 'tpl-slide-nordic-concrete',
    buildSlideDeck: () => cloneExactDeck(nordicConcretePayload),
  },
  {
    id: 'tpl-slide-motion-atelier',
    title: motionAtelierPayload.title || 'Cinematic Motion Atelier',
    type: 'slide',
    category: 'Design',
    badge: '6 Slides • Mechanical Wheel',
    icon: 'Sparkles',
    tags: ['Motion', 'Wheel', 'Morph'],
    description: 'Rotating mechanical wheel showcase with synchronized Morph orbit transforms, watchmaking photography, and fluid focus states.',
    previewSnippet: '6-slide rotating wheel Morph deck with orbital cards & macro craft photography.',
    content: 'tpl-slide-motion-atelier',
    buildSlideDeck: () => cloneExactDeck(motionAtelierPayload),
  },
  {
    id: 'tpl-slide-into-the-wild',
    title: intoTheWildPayload.title || 'Into the Wild',
    type: 'slide',
    category: 'Marketing',
    badge: '8 Slides • Multi-Photo Collage',
    icon: 'Mountain',
    tags: ['Nature', 'Adventure', 'Emerald'],
    description: '8-slide emerald expedition presentation featuring layered polaroid cover art, terrain comparisons, and animated push/wipe storytelling.',
    previewSnippet: '8-slide visual adventure deck with layered photo collage hero & push/wipe motion.',
    content: 'tpl-slide-into-the-wild',
    buildSlideDeck: () => cloneExactDeck(intoTheWildPayload),
  },
  {
    id: 'tpl-slide-explore-world',
    title: exploreWorldPayload.title || 'Explore the World – Beyond Boundaries',
    type: 'slide',
    category: 'Marketing',
    badge: '8 Slides • Travel Morph',
    icon: 'Globe',
    tags: ['Travel', 'Morph', 'Visual'],
    description: '8-slide global travel experience deck built with Morph vertical destination sliders and vivid photography.',
    previewSnippet: '8-slide destination slider deck with Morph transitions across global landscapes.',
    content: 'tpl-slide-explore-world',
    buildSlideDeck: () => cloneExactDeck(exploreWorldPayload),
  },
  {
    id: 'tpl-slide-future-ai',
    title: futureAiPayload.title || 'THE FUTURE OF ARTIFICIAL INTELLIGENCE',
    type: 'slide',
    category: 'Business',
    badge: '4 Slides • Keynote',
    icon: 'Cpu',
    tags: ['AI', 'Keynote', 'Reveal'],
    description: 'Executive AI transformation keynote combining atmospheric cover imagery, Morph opening, Push comparison, and Circular Reveal finale.',
    previewSnippet: '4-slide keynote mixing Morph, Push & Circular Reveal transitions on Intelligence Infrastructure.',
    content: 'tpl-slide-future-ai',
    buildSlideDeck: () => cloneExactDeck(futureAiPayload),
  },
  {
    id: 'tpl-slide-strategic-roadmap',
    title: strategicRoadmapPayload.title || '2026 Strategic Roadmap',
    type: 'slide',
    category: 'Business',
    badge: '4 Slides • Amber Horizon',
    icon: 'TrendingUp',
    tags: ['Roadmap', 'Amber', 'Strategy'],
    description: 'Warm Amber Horizon executive strategy deck stepping across milestone phases with directional momentum.',
    previewSnippet: '4-slide Amber Horizon roadmap across Step 1, Step 2, and Final Delivery milestones.',
    content: 'tpl-slide-strategic-roadmap',
    buildSlideDeck: () => cloneExactDeck(strategicRoadmapPayload),
  },
  {
    id: 'tpl-slide-last-lighthouse',
    title: lastLighthousePayload.title || 'The Last Lighthouse',
    type: 'slide',
    category: 'Personal',
    badge: '6 Slides • Narrative',
    icon: 'Award',
    tags: ['Storytelling', 'Atmospheric', 'Visual'],
    description: 'Atmospheric illustrated narrative presentation following coastal keeper scenes with dramatic full-bleed imagery.',
    previewSnippet: '6-slide illustrated visual story: The Keeper, The Storm, The Star, and Dawn.',
    content: 'tpl-slide-last-lighthouse',
    buildSlideDeck: () => cloneExactDeck(lastLighthousePayload),
  },
];

