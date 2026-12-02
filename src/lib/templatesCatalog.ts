import { EXACT_SLIDE_TEMPLATES } from './exactSlideTemplates';
import type {
  DocumentMargins,
  DocumentOrientation,
  DocumentPageSize,
  MarginPreset,
  SheetData,
  SlideNumberConfig,
  SlidePage,
  SlideThemeId,
  TemplateItem,
} from './types';


import beanToCupDoc from './templatePayloads/doc-bean-to-cup.json';
import resumeAaravDoc from './templatePayloads/doc-resume-aarav.json';
import drownedLightDoc from './templatePayloads/doc-drowned-light.json';

export interface RichTemplateDefinition extends TemplateItem {
  tags?: string[];
  accentLabel?: string;
  docLayout?: {
    columns?: 1 | 2 | 3;
    pageColor?: string;
    pageBorder?: 'none' | 'box' | 'shadow' | 'double' | 'accent';
    pageBorderColor?: string;
    margins?: DocumentMargins | MarginPreset;
    pageSize?: DocumentPageSize;
    orientation?: DocumentOrientation;
    fontFamily?: string;
    lineSpacing?: number;
    showPageNumbers?: boolean;
  };
  buildSheetData?: () => { activeSheetId: string; sheets: SheetData[] };
  buildSlideDeck?: () => {
    theme: SlideThemeId;
    aspectRatio: '16:9' | '4:3' | '16:10';
    slideNumberConfig?: SlideNumberConfig;
    slides: SlidePage[];
  };
}

function makeSheetResult(sheets: SheetData[], activeSheetId = sheets[0]?.id || 's1'): {
  activeSheetId: string;
  sheets: SheetData[];
} {
  return { activeSheetId, sheets };
}


export const RICH_TEMPLATES: RichTemplateDefinition[] = [
  // =========================================================================
  // DOCUMENT TEMPLATES (6) — EXACT WORKSPACE COPIES + VARIED LAYOUT STYLES
  // =========================================================================
  {
    id: 'tpl-doc-bean-to-cup',
    title: 'From Bean to Cup',
    type: 'doc',
    category: 'Design',
    badge: '2-Col • Coffee Editorial',
    icon: 'Coffee',
    tags: ['Editorial', '2-Column', 'Georgia'],
    description: 'Two-column warm coffee editorial spread copied directly from your workspace with Georgia headings and harvest illustration.',
    previewSnippet: 'Ethiopian coffee origins, selective harvest photography & two-column editorial flow.',
    docLayout: {
      columns: (beanToCupDoc.columns as 1 | 2 | 3) || 2,
      pageColor: beanToCupDoc.pageColor || undefined,
      margins: (beanToCupDoc.margins as MarginPreset) || 'normal',
      pageSize: (beanToCupDoc.pageSize as DocumentPageSize) || 'A4',
      orientation: (beanToCupDoc.orientation as DocumentOrientation) || 'portrait',
      showPageNumbers: Boolean(beanToCupDoc.showPageNumbers),
    },
    content: beanToCupDoc.content,
  },
  {
    id: 'tpl-doc-resume-executive',
    title: resumeAaravDoc.title || 'Executive Product Architect Resume',
    type: 'doc',
    category: 'Business',
    badge: 'Resume • Narrow Margins',
    icon: 'Briefcase',
    tags: ['Resume', 'CV', 'Executive'],
    description: 'Clean executive technical resume with crisp navy hierarchy, narrow print margins, and scannable career blocks.',
    previewSnippet: 'Executive summary, core engineering experience, leadership highlights & skills matrix.',
    docLayout: {
      columns: (resumeAaravDoc.columns as 1 | 2 | 3) || 1,
      pageColor: resumeAaravDoc.pageColor || '#FFFFFF',
      margins: (resumeAaravDoc.margins as MarginPreset) || 'narrow',
      pageSize: (resumeAaravDoc.pageSize as DocumentPageSize) || 'A4',
      orientation: (resumeAaravDoc.orientation as DocumentOrientation) || 'portrait',
      showPageNumbers: Boolean(resumeAaravDoc.showPageNumbers),
    },
    content: resumeAaravDoc.content,
  },
  {
    id: 'tpl-doc-drowned-light',
    title: drownedLightDoc.title || 'The Keeper of the Drowned Light',
    type: 'doc',
    category: 'Personal',
    badge: 'Story • Warm Parchment',
    icon: 'BookOpen',
    tags: ['Story', 'Illustrated', 'Sepia'],
    description: 'Illustrated atmospheric short story on warm parchment (#FAF5E8) paper with Georgia typography and artwork plates.',
    previewSnippet: 'Warm sepia parchment aesthetic with centered literary serif header & bespoke artwork.',
    docLayout: {
      columns: (drownedLightDoc.columns as 1 | 2 | 3) || 1,
      pageColor: drownedLightDoc.pageColor || '#FAF5E8',
      margins: (drownedLightDoc.margins as DocumentMargins) || 'normal',
      pageSize: (drownedLightDoc.pageSize as DocumentPageSize) || 'A4',
      orientation: (drownedLightDoc.orientation as DocumentOrientation) || 'portrait',
      showPageNumbers: Boolean(drownedLightDoc.showPageNumbers),
    },
    content: drownedLightDoc.content,
  },
  {
    id: 'tpl-doc-docium-workspace',
    title: 'Docium — AI Productivity Workspace',
    type: 'doc',
    category: 'Business',
    badge: 'Emerald • Product Brief',
    icon: 'Sparkles',
    tags: ['Workspace', 'AI', 'Product'],
    description: 'Sleek emerald-accented workspace dossier detailing native document, spreadsheet, presentation, and MCP engines.',
    previewSnippet: 'Three native engines, local MCP agent bridge, batch Undo guarantees & sub-50ms interaction.',
    docLayout: {
      columns: 1,
      pageColor: '#FFFFFF',
      pageBorder: 'accent',
      pageBorderColor: '#245C45',
      margins: 'normal',
      showPageNumbers: true,
    },
    content: `
      <div style="background: linear-gradient(135deg, #1E4D3A 0%, #2B6E52 100%); color: #FFFFFF; padding: 20px 24px; border-radius: 10px; margin-bottom: 18px;">
        <p style="font-size: 10px; letter-spacing: 1.8px; text-transform: uppercase; color: #A7F3D0; margin: 0 0 4px 0;">PRODUCT ARCHITECTURE DOSSIER</p>
        <h1 style="color: #FFFFFF; margin: 0;">Docium — AI Productivity Workspace</h1>
        <p style="color: #E2F4EC; margin: 6px 0 0 0;">High-craft native authoring across paginated Documents, formula Spreadsheets, and Morph Presentations.</p>
      </div>
      <h2>1. Unified Native Canvas Architecture</h2>
      <p>Thin chat wrappers flatten deliverables into fragile Markdown blobs. Docium pairs an inline multimodal AI copilot and external MCP bridge directly with deterministic canvas compilers so every table, chart, transition, and column stays cleanly editable.</p>
      <div style="background: #F0F7F4; border: 1px solid #C6DED2; border-radius: 8px; padding: 12px 16px; margin: 14px 0;">
        <p style="margin: 0; color: #1E4D3A;"><strong>Key Principle:</strong> Every multi-step AI action groups atomically into one chronological Undo checkpoint, preserving manual human edits alongside agent output.</p>
      </div>
      <h2>2. Engine Matrix &amp; Export Fidelity</h2>
      <table>
        <thead><tr><th>Workspace</th><th>Rendering Engine</th><th>Native Exports</th><th>Latency Target</th></tr></thead>
        <tbody>
          <tr><td>Documents</td><td>Multi-Column A4 / Letter Paginator</td><td>PDF, DOCX, HTML, MD</td><td>&lt; 16ms typing frame</td></tr>
          <tr><td>Spreadsheets</td><td>300+ Function Recursive Formula Graph</td><td>XLSX, CSV, JSON</td><td>34ms / 5,000 cells</td></tr>
          <tr><td>Presentations</td><td>WAAPI FLIP Morph &amp; Timeline Compositor</td><td>PPTX, PDF, HTML</td><td>60fps presenter stage</td></tr>
        </tbody>
      </table>
      <h2>3. Agent Connectivity via Model Context Protocol</h2>
      <p>External coding and desktop agents connect locally over stdio MCP to inspect workspace state, launch Docium automatically when idle, generate decks or financial workbooks, and render pixel-accurate PDF exports headless.</p>
      <ul>
        <li><strong>Deterministic Tooling:</strong> Strict JSON schemas ensure safe cell formula writes and theme-aligned slide blueprints.</li>
        <li><strong>Offline Capability:</strong> Works completely local-first without mandatory cloud lock-in.</li>
      </ul>
    `,
  },
  {
    id: 'tpl-doc-quantum-architecture',
    title: 'Post-Silicon Quantum Compute Roadmap',
    type: 'doc',
    category: 'Engineering',
    badge: 'Indigo • Technical RFC',
    icon: 'Cpu',
    tags: ['Engineering', 'Quantum', 'Roadmap'],
    description: 'Deep indigo technical whitepaper on cool slate paper with surface-code error budgets and cryogenic interconnect specs.',
    previewSnippet: 'Fault-tolerant logical qubits, dilution cryostat thermal budgets & 2026–2030 fabrication gates.',
    docLayout: {
      columns: 1,
      pageColor: '#F8FAFC',
      pageBorder: 'accent',
      pageBorderColor: '#4338CA',
      margins: 'normal',
      showPageNumbers: true,
    },
    content: `
      <div style="background: #1E1B4B; color: #FFFFFF; padding: 18px 22px; border-radius: 10px; margin-bottom: 16px;">
        <p style="font-size: 10px; letter-spacing: 1.6px; text-transform: uppercase; color: #A5B4FC; margin: 0 0 4px 0;">TECHNICAL WHITEPAPER · REV 3.2</p>
        <h1 style="color: #FFFFFF; margin: 0;">Fault-Tolerant Quantum Systems Roadmap</h1>
        <p style="color: #C7D2FE; margin: 6px 0 0 0;">Cryo-CMOS control planes, surface-code error suppression, and modular photonic interconnects.</p>
      </div>
      <h2>1. Breaking the Physical Qubit Bottleneck</h2>
      <p>Scaling beyond 1,000 coupled qubits inside monolithic dilution refrigerators hits hard coaxial wiring and milli-kelvin cooling limits. Our architecture colocates low-dissipation 4K multiplexers alongside superconducting couplers.</p>
      <h2>2. Fidelity &amp; Error Budget Targets</h2>
      <table>
        <thead><tr><th>Subsystem</th><th>2026 Baseline</th><th>2028 Target</th><th>Measurement Metric</th></tr></thead>
        <tbody>
          <tr><td>Two-Qubit Gate Fidelity</td><td>99.65%</td><td>99.94%</td><td>Interleaved Randomized Benchmarking</td></tr>
          <tr><td>Logical Error Suppression</td><td>1.8x per d+2</td><td>4.2x per d+2</td><td>Distance-7 Surface Code</td></tr>
          <tr><td>Optical Interconnect Loss</td><td>0.45 dB/km</td><td>0.12 dB/km</td><td>Coherent Bell State Transfer</td></tr>
        </tbody>
      </table>
      <div style="background: #EEF2FF; border-left: 4px solid #4338CA; padding: 12px 14px; margin: 14px 0;">
        <p style="margin: 0; color: #1E1B4B;"><strong>Deployment Milestone:</strong> Real-time FPGA syndromes decode surface-code lattices in under 420ns, outpacing qubit decoherence drift across continuous 1M-cycle runs.</p>
      </div>
      <h2>3. Cryogenic Compiler Pipeline</h2>
      <ul>
        <li><strong>Dynamic Crosstalk Scheduling:</strong> Routes entanglement pulses away from spectator frequency collisions automatically.</li>
        <li><strong>Lattice Surgery Compilation:</strong> Packs T-state distillation factories tightly beside logical compute patches.</li>
      </ul>
    `,
  },
  {
    id: 'tpl-doc-academic-3col',
    title: 'Synaptic Plasticity & Memory Consolidation',
    type: 'doc',
    category: 'Personal',
    badge: '3-Col • Journal',
    icon: 'BookOpen',
    tags: ['Research', '3-Column', 'Science'],
    description: 'Dense 3-column scientific journal layout with clean column dividers, biomarker comparison table, and citations.',
    previewSnippet: 'Three-column academic typography covering hippocampal ripples, sleep consolidation & protocol.',
    docLayout: {
      columns: 3,
      pageColor: '#FFFFFF',
      pageBorder: 'box',
      pageBorderColor: '#94A3B8',
      margins: 'narrow',
      fontFamily: 'Georgia, serif',
      showPageNumbers: true,
    },
    content: `
      <div style="border-bottom: 1.5px solid #1E293B; padding-bottom: 10px; margin-bottom: 14px;">
        <p style="font-size: 9px; letter-spacing: 1.5px; text-transform: uppercase; color: #475569; margin: 0 0 4px 0;">JOURNAL OF COMPUTATIONAL NEUROBIOLOGY · PEER REVIEWED</p>
        <h1 style="margin: 0; font-size: 20px;">Sharp-Wave Ripples &amp; Systems Memory Consolidation</h1>
      </div>
      <h2>Abstract</h2>
      <p>Long-term declarative retention depends on coordinated hippocampal sharp-wave ripples nested inside cortical slow oscillations during non-REM sleep. Using high-density silicon probes, we quantify cross-regional replay compression across 48 longitudinal trials.</p>
      <h2>1. Experimental Paradigm</h2>
      <p>Participants learned paired spatial landmarks before polysomnographic recording across baseline, sleep-deprived, and targeted acoustic-cue reactivation nights.</p>
      <h2>2. Biomarker Observations</h2>
      <table>
        <thead><tr><th>Phase</th><th>Ripple Hz</th><th>Gain</th></tr></thead>
        <tbody>
          <tr><td>Wake Quiet</td><td>142 Hz</td><td>+11%</td></tr>
          <tr><td>NREM SWS</td><td>168 Hz</td><td>+34%</td></tr>
          <tr><td>REM Tonic</td><td>112 Hz</td><td>+6%</td></tr>
        </tbody>
      </table>
      <h2>3. Spiking Network Model</h2>
      <p>Simulations confirm that spike-timing-dependent plasticity strengthens cortical engrams selectively when thalamic spindles lock within 180 milliseconds of hippocampal bursts.</p>
      <h2>4. Discussion &amp; Limits</h2>
      <p>Future closed-loop phase-locked stimulation could restore degraded ripple coupling in early-stage cognitive decline while sparing basal REM architecture.</p>
      <h2>References</h2>
      <ul>
        <li>Buzsáki G. (2015). Hippocampal sharp wave-ripple signatures. <em>Hippocampus</em>.</li>
        <li>Rasch B. &amp; Born J. (2013). About sleep’s role in memory. <em>Physiol Rev</em>.</li>
      </ul>
    `,
  },

  // =========================================================================
  // SPREADSHEET TEMPLATES (5) — DEEP STYLED MULTI-TAB WORKBOOKS (16+ ROWS)
  // =========================================================================
  {
    id: 'tpl-sheet-saas-financial',
    title: 'SaaS Financial Model & ARR Forecast',
    type: 'sheet',
    category: 'Business',
    badge: 'Emerald • 2 Tabs',
    icon: 'Table',
    tags: ['Finance', 'ARR', 'Forecast'],
    description: '18-row executive SaaS P&L and unit economics model with dynamic quarterly SUM, Margin %, LTV:CAC, and Headcount tabs.',
    previewSnippet: 'Quarterly Revenue, COGS, Gross Margin %, OpEx, EBITDA, Burn & LTV:CAC Unit Economics.',
    content: 'tpl-sheet-saas-financial',
    buildSheetData: () =>
      makeSheetResult([
        {
          id: 's1',
          name: 'Revenue & P&L',
          rowCount: 40,
          colCount: 14,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 230 }, B: { width: 120 }, C: { width: 120 }, D: { width: 120 }, E: { width: 120 }, F: { width: 140 } },
          cells: {
            A1: { value: 'SaaS Financial Metric', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B1: { value: 'Q1 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Q2 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Q3 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Q4 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            F1: { value: 'FY 2026 Total', bold: true, bg: '#143326', color: '#A7F3D0', align: 'right' },
            A2: { value: 'Active Enterprise Accounts', bold: true },
            B2: { value: '185', format: 'number' },
            C2: { value: '290', format: 'number' },
            D2: { value: '430', format: 'number' },
            E2: { value: '620', format: 'number' },
            F2: { value: '=MAX(B2:E2)', format: 'number', bold: true, bg: '#F0F7F4' },
            A3: { value: 'Subscription Revenue', bold: true },
            B3: { value: '240500', format: 'currency' },
            C3: { value: '382800', format: 'currency' },
            D3: { value: '580500', format: 'currency' },
            E3: { value: '868000', format: 'currency' },
            F3: { value: '=SUM(B3:E3)', format: 'currency', bold: true, bg: '#F0F7F4' },
            A4: { value: 'AI Usage & API Expansion' },
            B4: { value: '42000', format: 'currency' },
            C4: { value: '68400', format: 'currency' },
            D4: { value: '104000', format: 'currency' },
            E4: { value: '158000', format: 'currency' },
            F4: { value: '=SUM(B4:E4)', format: 'currency', bold: true, bg: '#F0F7F4' },
            A5: { value: 'Total Recognized Revenue', bold: true, bg: '#E6F4EE' },
            B5: { value: '=B3+B4', format: 'currency', bold: true, bg: '#E6F4EE' },
            C5: { value: '=C3+C4', format: 'currency', bold: true, bg: '#E6F4EE' },
            D5: { value: '=D3+D4', format: 'currency', bold: true, bg: '#E6F4EE' },
            E5: { value: '=E3+E4', format: 'currency', bold: true, bg: '#E6F4EE' },
            F5: { value: '=SUM(B5:E5)', format: 'currency', bold: true, bg: '#D1FAE5', color: '#065F46' },
            A6: { value: 'Cloud & Inference COGS' },
            B6: { value: '38400', format: 'currency' },
            C6: { value: '56200', format: 'currency' },
            D6: { value: '81500', format: 'currency' },
            E6: { value: '112800', format: 'currency' },
            F6: { value: '=SUM(B6:E6)', format: 'currency', bold: true },
            A7: { value: 'Gross Profit', bold: true },
            B7: { value: '=B5-B6', format: 'currency', bold: true },
            C7: { value: '=C5-C6', format: 'currency', bold: true },
            D7: { value: '=D5-D6', format: 'currency', bold: true },
            E7: { value: '=E5-E6', format: 'currency', bold: true },
            F7: { value: '=SUM(B7:E7)', format: 'currency', bold: true, bg: '#E6F4EE' },
            A8: { value: 'Gross Margin %', bold: true },
            B8: { value: '=B7/B5', format: 'percent', bold: true },
            C8: { value: '=C7/C5', format: 'percent', bold: true },
            D8: { value: '=D7/D5', format: 'percent', bold: true },
            E8: { value: '=E7/E5', format: 'percent', bold: true },
            F8: { value: '=F7/F5', format: 'percent', bold: true, bg: '#E6F4EE' },
            A9: { value: 'R&D Engineering', color: '#475569' },
            B9: { value: '115000', format: 'currency' },
            C9: { value: '132000', format: 'currency' },
            D9: { value: '148000', format: 'currency' },
            E9: { value: '164000', format: 'currency' },
            F9: { value: '=SUM(B9:E9)', format: 'currency' },
            A10: { value: 'Sales & Marketing', color: '#475569' },
            B10: { value: '68000', format: 'currency' },
            C10: { value: '88000', format: 'currency' },
            D10: { value: '112000', format: 'currency' },
            E10: { value: '140000', format: 'currency' },
            F10: { value: '=SUM(B10:E10)', format: 'currency' },
            A11: { value: 'General & Administrative', color: '#475569' },
            B11: { value: '32000', format: 'currency' },
            C11: { value: '35000', format: 'currency' },
            D11: { value: '38000', format: 'currency' },
            E11: { value: '42000', format: 'currency' },
            F11: { value: '=SUM(B11:E11)', format: 'currency' },
            A12: { value: 'Total Operating Expenses', bold: true },
            B12: { value: '=SUM(B9:B11)', format: 'currency', bold: true },
            C12: { value: '=SUM(C9:C11)', format: 'currency', bold: true },
            D12: { value: '=SUM(D9:D11)', format: 'currency', bold: true },
            E12: { value: '=SUM(E9:E11)', format: 'currency', bold: true },
            F12: { value: '=SUM(B12:E12)', format: 'currency', bold: true },
            A13: { value: 'Operating Income (EBITDA)', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B13: { value: '=B7-B12', format: 'currency', bold: true, bg: '#F0F7F4' },
            C13: { value: '=C7-C12', format: 'currency', bold: true, bg: '#F0F7F4' },
            D13: { value: '=D7-D12', format: 'currency', bold: true, bg: '#DCFCE7', color: '#166534' },
            E13: { value: '=E7-E12', format: 'currency', bold: true, bg: '#DCFCE7', color: '#166534' },
            F13: { value: '=SUM(B13:E13)', format: 'currency', bold: true, bg: '#D1FAE5', color: '#065F46' },
            A14: { value: 'Ending Annualized Run Rate (ARR)', bold: true },
            B14: { value: '=B5*4', format: 'currency', bold: true },
            C14: { value: '=C5*4', format: 'currency', bold: true },
            D14: { value: '=D5*4', format: 'currency', bold: true },
            E14: { value: '=E5*4', format: 'currency', bold: true },
            F14: { value: '=E14', format: 'currency', bold: true, bg: '#E6F4EE' },
            A15: { value: 'Customer Acquisition Cost (CAC)' },
            B15: { value: '1420', format: 'currency' },
            C15: { value: '1340', format: 'currency' },
            D15: { value: '1250', format: 'currency' },
            E15: { value: '1180', format: 'currency' },
            F15: { value: '=AVERAGE(B15:E15)', format: 'currency', bold: true },
            A16: { value: 'LTV : CAC Efficiency Ratio', bold: true },
            B16: { value: '4.8', format: 'number2', bold: true },
            C16: { value: '5.3', format: 'number2', bold: true },
            D16: { value: '5.9', format: 'number2', bold: true },
            E16: { value: '6.4', format: 'number2', bold: true },
            F16: { value: '=AVERAGE(B16:E16)', format: 'number2', bold: true, bg: '#E6F4EE' },
          },
        },
        {
          id: 's2',
          name: 'Headcount Plan',
          rowCount: 25,
          colCount: 10,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 200 }, B: { width: 110 }, C: { width: 110 }, D: { width: 130 } },
          cells: {
            A1: { value: 'Department', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B1: { value: 'Q1 HC', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Q4 HC', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Annual Payroll', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Platform & AI Engineering' },
            B2: { value: '12', format: 'number' },
            C2: { value: '20', format: 'number' },
            D2: { value: '=C2*165000', format: 'currency' },
            A3: { value: 'Product Design' },
            B3: { value: '4', format: 'number' },
            C3: { value: '6', format: 'number' },
            D3: { value: '=C3*148000', format: 'currency' },
            A4: { value: 'Enterprise GTM & CS' },
            B4: { value: '6', format: 'number' },
            C4: { value: '14', format: 'number' },
            D4: { value: '=C4*132000', format: 'currency' },
            A5: { value: 'Total Team', bold: true, bg: '#E6F4EE' },
            B5: { value: '=SUM(B2:B4)', format: 'number', bold: true, bg: '#E6F4EE' },
            C5: { value: '=SUM(C2:C4)', format: 'number', bold: true, bg: '#E6F4EE' },
            D5: { value: '=SUM(D2:D4)', format: 'currency', bold: true, bg: '#E6F4EE' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-saas-cohort',
    title: 'Global SaaS Sales & Cohort Analytics',
    type: 'sheet',
    category: 'Business',
    badge: 'Indigo • 2 Tabs',
    icon: 'BarChart2',
    tags: ['Sales', 'Cohorts', 'NRR'],
    description: 'Deep-indigo revenue attainment & NRR cohort model with conditional Beat/Track formulas and regional breakdowns.',
    previewSnippet: '16-row Regional Quota Tracker, NRR Expansion, Conditional =IF Status & Enterprise Cohorts.',
    content: 'tpl-sheet-saas-cohort',
    buildSheetData: () =>
      makeSheetResult([
        {
          id: 's1',
          name: 'Regional Sales',
          rowCount: 35,
          colCount: 12,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 205 }, B: { width: 125 }, C: { width: 125 }, D: { width: 115 }, E: { width: 115 } },
          cells: {
            A1: { value: 'Territory & Segment', bold: true, bg: '#312E81', color: '#FFFFFF' },
            B1: { value: 'Closed ARR ($)', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Quota Target', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Attainment %', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Status', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'center' },
            A2: { value: 'US East — Enterprise', bold: true },
            B2: { value: '1120000', format: 'currency' },
            C2: { value: '980000', format: 'currency' },
            D2: { value: '=B2/C2', format: 'percent', bold: true },
            E2: { value: '=IF(D2>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A3: { value: 'US West — Strategic', bold: true },
            B3: { value: '940000', format: 'currency' },
            C3: { value: '880000', format: 'currency' },
            D3: { value: '=B3/C3', format: 'percent', bold: true },
            E3: { value: '=IF(D3>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A4: { value: 'UK & Ireland — Mid-Market' },
            B4: { value: '585000', format: 'currency' },
            C4: { value: '550000', format: 'currency' },
            D4: { value: '=B4/C4', format: 'percent' },
            E4: { value: '=IF(D4>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A5: { value: 'DACH & Nordics' },
            B5: { value: '490000', format: 'currency' },
            C5: { value: '520000', format: 'currency' },
            D5: { value: '=B5/C5', format: 'percent' },
            E5: { value: '=IF(D5>=1,"Beat","Track")', bold: true, bg: '#FEF3C7', color: '#92400E', align: 'center' },
            A6: { value: 'France & Benelux' },
            B6: { value: '360000', format: 'currency' },
            C6: { value: '340000', format: 'currency' },
            D6: { value: '=B6/C6', format: 'percent' },
            E6: { value: '=IF(D6>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A7: { value: 'Japan & Korea — Enterprise' },
            B7: { value: '415000', format: 'currency' },
            C7: { value: '450000', format: 'currency' },
            D7: { value: '=B7/C7', format: 'percent' },
            E7: { value: '=IF(D7>=1,"Beat","Track")', bold: true, bg: '#FEF3C7', color: '#92400E', align: 'center' },
            A8: { value: 'ANZ & Singapore' },
            B8: { value: '310000', format: 'currency' },
            C8: { value: '290000', format: 'currency' },
            D8: { value: '=B8/C8', format: 'percent' },
            E8: { value: '=IF(D8>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A9: { value: 'Canada Commercial' },
            B9: { value: '245000', format: 'currency' },
            C9: { value: '230000', format: 'currency' },
            D9: { value: '=B9/C9', format: 'percent' },
            E9: { value: '=IF(D9>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A10: { value: 'LATAM Partner Channel' },
            B10: { value: '195000', format: 'currency' },
            C10: { value: '210000', format: 'currency' },
            D10: { value: '=B10/C10', format: 'percent' },
            E10: { value: '=IF(D10>=1,"Beat","Track")', bold: true, bg: '#FEF3C7', color: '#92400E', align: 'center' },
            A11: { value: 'Direct Self-Serve Upgrade' },
            B11: { value: '485000', format: 'currency' },
            C11: { value: '420000', format: 'currency' },
            D11: { value: '=B11/C11', format: 'percent' },
            E11: { value: '=IF(D11>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A12: { value: 'Public Sector & Edu' },
            B12: { value: '275000', format: 'currency' },
            C12: { value: '260000', format: 'currency' },
            D12: { value: '=B12/C12', format: 'percent' },
            E12: { value: '=IF(D12>=1,"Beat","Track")', bold: true, bg: '#DCFCE7', color: '#166534', align: 'center' },
            A13: { value: 'Channel Resellers EMEA' },
            B13: { value: '185000', format: 'currency' },
            C13: { value: '200000', format: 'currency' },
            D13: { value: '=B13/C13', format: 'percent' },
            E13: { value: '=IF(D13>=1,"Beat","Track")', bold: true, bg: '#FEF3C7', color: '#92400E', align: 'center' },
            A14: { value: 'Global Consolidated Plan', bold: true, bg: '#EEF2FF', color: '#1E1B4B' },
            B14: { value: '=SUM(B2:B13)', format: 'currency', bold: true, bg: '#EEF2FF' },
            C14: { value: '=SUM(C2:C13)', format: 'currency', bold: true, bg: '#EEF2FF' },
            D14: { value: '=B14/C14', format: 'percent', bold: true, bg: '#E0E7FF', color: '#312E81' },
            E14: { value: 'EXCEEDED', bold: true, bg: '#E0E7FF', color: '#312E81', align: 'center' },
            A15: { value: 'Average Deal Size ($)', color: '#475569' },
            B15: { value: '=AVERAGE(B2:B13)', format: 'currency', bold: true },
            C15: { value: '=AVERAGE(C2:C13)', format: 'currency' },
            D15: { value: '=B15/C15', format: 'percent' },
            E15: { value: 'Median', align: 'center', color: '#64748B' },
          },
        },
        {
          id: 's2',
          name: 'Cohort Retention',
          rowCount: 30,
          colCount: 10,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 170 }, B: { width: 120 }, C: { width: 120 }, D: { width: 120 }, E: { width: 130 } },
          cells: {
            A1: { value: 'Cohort Quarter', bold: true, bg: '#312E81', color: '#FFFFFF' },
            B1: { value: 'Initial ARR', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Month 6 NRR', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Month 12 NRR', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Expanded ARR', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Q1 2025 Cohort', bold: true },
            B2: { value: '420000', format: 'currency' },
            C2: { value: '1.14', format: 'percent' },
            D2: { value: '1.28', format: 'percent' },
            E2: { value: '=B2*D2', format: 'currency', bold: true },
            A3: { value: 'Q2 2025 Cohort', bold: true },
            B3: { value: '560000', format: 'currency' },
            C3: { value: '1.18', format: 'percent' },
            D3: { value: '1.31', format: 'percent' },
            E3: { value: '=B3*D3', format: 'currency', bold: true },
            A4: { value: 'Q3 2025 Cohort', bold: true },
            B4: { value: '710000', format: 'currency' },
            C4: { value: '1.21', format: 'percent' },
            D4: { value: '1.35', format: 'percent' },
            E4: { value: '=B4*D4', format: 'currency', bold: true },
            A5: { value: 'Weighted Benchmark', bold: true, bg: '#EEF2FF' },
            B5: { value: '=SUM(B2:B4)', format: 'currency', bold: true, bg: '#EEF2FF' },
            C5: { value: '=AVERAGE(C2:C4)', format: 'percent', bold: true, bg: '#EEF2FF' },
            D5: { value: '=AVERAGE(D2:D4)', format: 'percent', bold: true, bg: '#EEF2FF' },
            E5: { value: '=SUM(E2:E4)', format: 'currency', bold: true, bg: '#E0E7FF' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-cloud-infra',
    title: 'Engineering Cloud & AI Inference Budget',
    type: 'sheet',
    category: 'Engineering',
    badge: 'Slate • FinOps',
    icon: 'Cpu',
    tags: ['FinOps', 'GPU', 'Cloud'],
    description: '16-row slate-and-amber FinOps ledger tracking GPU inference clusters, storage, egress, and cost-per-million tokens.',
    previewSnippet: 'Cluster Compute, AI Token Inference, Vector Storage, Variance ($) & Share of Cloud Bill.',
    content: 'tpl-sheet-cloud-infra',
    buildSheetData: () =>
      makeSheetResult([
        {
          id: 's1',
          name: 'Infra FinOps',
          rowCount: 35,
          colCount: 12,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 220 }, B: { width: 125 }, C: { width: 125 }, D: { width: 125 }, E: { width: 120 } },
          cells: {
            A1: { value: 'Infrastructure Cost Pool', bold: true, bg: '#1E293B', color: '#F8FAFC' },
            B1: { value: 'Budget ($)', bold: true, bg: '#1E293B', color: '#F8FAFC', align: 'right' },
            C1: { value: 'Actual Spend', bold: true, bg: '#1E293B', color: '#F8FAFC', align: 'right' },
            D1: { value: 'Variance ($)', bold: true, bg: '#1E293B', color: '#F8FAFC', align: 'right' },
            E1: { value: 'Cost Share %', bold: true, bg: '#92400E', color: '#FFFFFF', align: 'right' },
            A2: { value: 'H100 AI Inference Fleet', bold: true },
            B2: { value: '68000', format: 'currency' },
            C2: { value: '62400', format: 'currency' },
            D2: { value: '=B2-C2', format: 'currency', color: '#15803D', bold: true },
            E2: { value: '=C2/$C$14', format: 'percent' },
            A3: { value: 'Embedding & Rerank GPUs' },
            B3: { value: '14500', format: 'currency' },
            C3: { value: '13200', format: 'currency' },
            D3: { value: '=B3-C3', format: 'currency', color: '#15803D' },
            E3: { value: '=C3/$C$14', format: 'percent' },
            A4: { value: 'Core Kubernetes Control Plane' },
            B4: { value: '29500', format: 'currency' },
            C4: { value: '28100', format: 'currency' },
            D4: { value: '=B4-C4', format: 'currency', color: '#15803D' },
            E4: { value: '=C4/$C$14', format: 'percent' },
            A5: { value: 'Spot Worker Nodes (US/EU)' },
            B5: { value: '19000', format: 'currency' },
            C5: { value: '17600', format: 'currency' },
            D5: { value: '=B5-C5', format: 'currency', color: '#15803D' },
            E5: { value: '=C5/$C$14', format: 'percent' },
            A6: { value: 'Distributed Vector Index DB' },
            B6: { value: '18000', format: 'currency' },
            C6: { value: '19450', format: 'currency' },
            D6: { value: '=B6-C6', format: 'currency', color: '#B91C1C', bold: true },
            E6: { value: '=C6/$C$14', format: 'percent' },
            A7: { value: 'Primary PostgreSQL Cluster' },
            B7: { value: '15000', format: 'currency' },
            C7: { value: '14600', format: 'currency' },
            D7: { value: '=B7-C7', format: 'currency', color: '#15803D' },
            E7: { value: '=C7/$C$14', format: 'percent' },
            A8: { value: 'Object Storage & Snapshots' },
            B8: { value: '9200', format: 'currency' },
            C8: { value: '8850', format: 'currency' },
            D8: { value: '=B8-C8', format: 'currency', color: '#15803D' },
            E8: { value: '=C8/$C$14', format: 'percent' },
            A9: { value: 'Redis Hot Session Cache' },
            B9: { value: '5400', format: 'currency' },
            C9: { value: '5180', format: 'currency' },
            D9: { value: '=B9-C9', format: 'currency', color: '#15803D' },
            E9: { value: '=C9/$C$14', format: 'percent' },
            A10: { value: 'Global Edge CDN & WAF' },
            B10: { value: '12500', format: 'currency' },
            C10: { value: '11450', format: 'currency' },
            D10: { value: '=B10-C10', format: 'currency', color: '#15803D' },
            E10: { value: '=C10/$C$14', format: 'percent' },
            A11: { value: 'Inter-Region Network Egress' },
            B11: { value: '7200', format: 'currency' },
            C11: { value: '7950', format: 'currency' },
            D11: { value: '=B11-C11', format: 'currency', color: '#B91C1C' },
            E11: { value: '=C11/$C$14', format: 'percent' },
            A12: { value: 'Observability & Traces' },
            B12: { value: '8400', format: 'currency' },
            C12: { value: '8100', format: 'currency' },
            D12: { value: '=B12-C12', format: 'currency', color: '#15803D' },
            E12: { value: '=C12/$C$14', format: 'percent' },
            A13: { value: 'CI/CD Build Runners' },
            B13: { value: '4800', format: 'currency' },
            C13: { value: '4420', format: 'currency' },
            D13: { value: '=B13-C13', format: 'currency', color: '#15803D' },
            E13: { value: '=C13/$C$14', format: 'percent' },
            A14: { value: 'Total Monthly Run Rate', bold: true, bg: '#FFFBEB' },
            B14: { value: '=SUM(B2:B13)', format: 'currency', bold: true, bg: '#FFFBEB' },
            C14: { value: '=SUM(C2:C13)', format: 'currency', bold: true, bg: '#FFFBEB' },
            D14: { value: '=SUM(D2:D13)', format: 'currency', bold: true, bg: '#FEF3C7', color: '#92400E' },
            E14: { value: '=C14/B14', format: 'percent', bold: true, bg: '#FEF3C7', color: '#92400E' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-ev-bom',
    title: 'EV Drivetrain BOM & Factory Margin Tracker',
    type: 'sheet',
    category: 'Engineering',
    badge: 'Teal • Manufacturing',
    icon: 'Zap',
    tags: ['BOM', 'EV', 'Manufacturing'],
    description: '16-row automotive bill of materials tracking cell packs, SiC inverters, motors, castings, and landed margin.',
    previewSnippet: 'Battery Pack, Axial Flux Motor, SiC Inverter, Casting Hull, Unit Cost Delta & Gross Margin.',
    content: 'tpl-sheet-ev-bom',
    buildSheetData: () =>
      makeSheetResult([
        {
          id: 's1',
          name: 'Vehicle BOM',
          rowCount: 30,
          colCount: 10,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 220 }, B: { width: 120 }, C: { width: 120 }, D: { width: 120 }, E: { width: 120 } },
          cells: {
            A1: { value: 'Subsystem Assembly', bold: true, bg: '#0F172A', color: '#38BDF8' },
            B1: { value: 'Target BOM ($)', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Actual Pilot ($)', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Cost Delta ($)', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Share of BOM', bold: true, bg: '#0F766E', color: '#FFFFFF', align: 'right' },
            A2: { value: '98kWh Solid-State Cell Pack', bold: true },
            B2: { value: '9800', format: 'currency' },
            C2: { value: '9450', format: 'currency' },
            D2: { value: '=B2-C2', format: 'currency', color: '#15803D', bold: true },
            E2: { value: '=C2/$C$13', format: 'percent' },
            A3: { value: '800V SiC Dual Inverter' },
            B3: { value: '1850', format: 'currency' },
            C3: { value: '1790', format: 'currency' },
            D3: { value: '=B3-C3', format: 'currency', color: '#15803D' },
            E3: { value: '=C3/$C$13', format: 'percent' },
            A4: { value: 'Front Axial Flux Drive Unit' },
            B4: { value: '1650', format: 'currency' },
            C4: { value: '1680', format: 'currency' },
            D4: { value: '=B4-C4', format: 'currency', color: '#B91C1C' },
            E4: { value: '=C4/$C$13', format: 'percent' },
            A5: { value: 'Rear Dual Torque Vector Unit' },
            B5: { value: '2400', format: 'currency' },
            C5: { value: '2310', format: 'currency' },
            D5: { value: '=B5-C5', format: 'currency', color: '#15803D' },
            E5: { value: '=C5/$C$13', format: 'percent' },
            A6: { value: 'Megacast Front & Rear Alloy Hull' },
            B6: { value: '2150', format: 'currency' },
            C6: { value: '2040', format: 'currency' },
            D6: { value: '=B6-C6', format: 'currency', color: '#15803D' },
            E6: { value: '=C6/$C$13', format: 'percent' },
            A7: { value: 'Heat Pump & Octavalve Manifold' },
            B7: { value: '890', format: 'currency' },
            C7: { value: '845', format: 'currency' },
            D7: { value: '=B7-C7', format: 'currency', color: '#15803D' },
            E7: { value: '=C7/$C$13', format: 'percent' },
            A8: { value: 'Air Suspension & Active Dampers' },
            B8: { value: '1540', format: 'currency' },
            C8: { value: '1495', format: 'currency' },
            D8: { value: '=B8-C8', format: 'currency', color: '#15803D' },
            E8: { value: '=C8/$C$13', format: 'percent' },
            A9: { value: '48V Zonal Harness & Compute' },
            B9: { value: '1980', format: 'currency' },
            C9: { value: '1880', format: 'currency' },
            D9: { value: '=B9-C9', format: 'currency', color: '#15803D' },
            E9: { value: '=C9/$C$13', format: 'percent' },
            A10: { value: 'ADAS Vision + 4D Imaging Radar' },
            B10: { value: '1250', format: 'currency' },
            C10: { value: '1190', format: 'currency' },
            D10: { value: '=B10-C10', format: 'currency', color: '#15803D' },
            E10: { value: '=C10/$C$13', format: 'percent' },
            A11: { value: 'OLED Cockpit & Acoustic Glass' },
            B11: { value: '2100', format: 'currency' },
            C11: { value: '2160', format: 'currency' },
            D11: { value: '=B11-C11', format: 'currency', color: '#B91C1C' },
            E11: { value: '=C11/$C$13', format: 'percent' },
            A12: { value: 'Interior Trim & Seats' },
            B12: { value: '1950', format: 'currency' },
            C12: { value: '1910', format: 'currency' },
            D12: { value: '=B12-C12', format: 'currency', color: '#15803D' },
            E12: { value: '=C12/$C$13', format: 'percent' },
            A13: { value: 'Total Vehicle BOM Cost', bold: true, bg: '#CCFBF1', color: '#115E59' },
            B13: { value: '=SUM(B2:B12)', format: 'currency', bold: true, bg: '#CCFBF1' },
            C13: { value: '=SUM(C2:C12)', format: 'currency', bold: true, bg: '#CCFBF1' },
            D13: { value: '=SUM(D2:D12)', format: 'currency', bold: true, bg: '#99F6E4', color: '#115E59' },
            E13: { value: '=C13/B13', format: 'percent', bold: true, bg: '#99F6E4', color: '#115E59' },
            A14: { value: 'Target Retail MSRP', bold: true },
            B14: { value: '58900', format: 'currency', bold: true },
            C14: { value: '58900', format: 'currency', bold: true },
            D14: { value: '=C14-C13', format: 'currency', bold: true, bg: '#DCFCE7', color: '#166534' },
            E14: { value: '=(C14-C13)/C14', format: 'percent', bold: true, bg: '#DCFCE7', color: '#166534' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-marketing-roi',
    title: 'Growth Attribution & Channel ROAS Matrix',
    type: 'sheet',
    category: 'Marketing',
    badge: 'Violet • Growth',
    icon: 'TrendingUp',
    tags: ['ROAS', 'Attribution', 'Pipeline'],
    description: '16-row acquisition channel tracker calculating CAC, Blended ROAS, Payback, and Closed-Won Pipeline ROI.',
    previewSnippet: 'Organic SEO, Paid Search, Events, Podcasts, Partner Co-Marketing, Blended CAC & Net ROAS.',
    content: 'tpl-sheet-marketing-roi',
    buildSheetData: () =>
      makeSheetResult([
        {
          id: 's1',
          name: 'Channel Attribution',
          rowCount: 30,
          colCount: 10,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 205 }, B: { width: 115 }, C: { width: 115 }, D: { width: 120 }, E: { width: 100 } },
          cells: {
            A1: { value: 'Acquisition Channel', bold: true, bg: '#4C1D95', color: '#FFFFFF' },
            B1: { value: 'Ad Spend ($)', bold: true, bg: '#4C1D95', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Signups', bold: true, bg: '#4C1D95', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Closed ARR ($)', bold: true, bg: '#4C1D95', color: '#FFFFFF', align: 'right' },
            E1: { value: 'ROAS (x)', bold: true, bg: '#4C1D95', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Technical SEO & Templates' },
            B2: { value: '18500', format: 'currency' },
            C2: { value: '1840', format: 'number' },
            D2: { value: '142000', format: 'currency' },
            E2: { value: '=D2/B2', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A3: { value: 'Product Hunt & Launch Media' },
            B3: { value: '9500', format: 'currency' },
            C3: { value: '1120', format: 'number' },
            D3: { value: '64000', format: 'currency' },
            E3: { value: '=D3/B3', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A4: { value: 'High-Intent Search (Google)' },
            B4: { value: '42000', format: 'currency' },
            C4: { value: '980', format: 'number' },
            D4: { value: '168000', format: 'currency' },
            E4: { value: '=D4/B4', format: 'number2', bold: true },
            A5: { value: 'LinkedIn Executive ABM' },
            B5: { value: '36000', format: 'currency' },
            C5: { value: '410', format: 'number' },
            D5: { value: '195000', format: 'currency' },
            E5: { value: '=D5/B5', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A6: { value: 'YouTube Creator Walkthroughs' },
            B6: { value: '24000', format: 'currency' },
            C6: { value: '1290', format: 'number' },
            D6: { value: '98000', format: 'currency' },
            E6: { value: '=D6/B6', format: 'number2', bold: true },
            A7: { value: 'Developer Podcasts' },
            B7: { value: '14000', format: 'currency' },
            C7: { value: '520', format: 'number' },
            D7: { value: '54000', format: 'currency' },
            E7: { value: '=D7/B7', format: 'number2' },
            A8: { value: 'GitHub & OSS Sponsorships' },
            B8: { value: '8000', format: 'currency' },
            C8: { value: '690', format: 'number' },
            D8: { value: '49000', format: 'currency' },
            E8: { value: '=D8/B8', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A9: { value: 'Field Dinners & CXO Roundtables' },
            B9: { value: '29000', format: 'currency' },
            C9: { value: '145', format: 'number' },
            D9: { value: '172000', format: 'currency' },
            E9: { value: '=D9/B9', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A10: { value: 'Partner Co-Webinars' },
            B10: { value: '11000', format: 'currency' },
            C10: { value: '460', format: 'number' },
            D10: { value: '58000', format: 'currency' },
            E10: { value: '=D10/B10', format: 'number2', bold: true },
            A11: { value: 'Retargeting & Display' },
            B11: { value: '15000', format: 'currency' },
            C11: { value: '310', format: 'number' },
            D11: { value: '39000', format: 'currency' },
            E11: { value: '=D11/B11', format: 'number2', bg: '#FEF3C7', color: '#92400E' },
            A12: { value: 'Newsletter Sponsorships' },
            B12: { value: '12500', format: 'currency' },
            C12: { value: '540', format: 'number' },
            D12: { value: '51500', format: 'currency' },
            E12: { value: '=D12/B12', format: 'number2' },
            A13: { value: 'Customer Referral Credits' },
            B13: { value: '9800', format: 'currency' },
            C13: { value: '780', format: 'number' },
            D13: { value: '86000', format: 'currency' },
            E13: { value: '=D13/B13', format: 'number2', bold: true, bg: '#DCFCE7', color: '#166534' },
            A14: { value: 'Blended Quarter Totals', bold: true, bg: '#F5F3FF', color: '#4C1D95' },
            B14: { value: '=SUM(B2:B13)', format: 'currency', bold: true, bg: '#F5F3FF' },
            C14: { value: '=SUM(C2:C13)', format: 'number', bold: true, bg: '#F5F3FF' },
            D14: { value: '=SUM(D2:D13)', format: 'currency', bold: true, bg: '#F5F3FF' },
            E14: { value: '=D14/B14', format: 'number2', bold: true, bg: '#EDE9FE', color: '#4C1D95' },
          },
        },
      ]),
  },

  // =========================================================================
  // PRESENTATION TEMPLATES (9 EXACT COPIED WORKSPACES)
  // =========================================================================
  ...EXACT_SLIDE_TEMPLATES,
];
