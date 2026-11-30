import type {
  SheetData,
  SlidePage,
  SlideThemeId,
  TemplateItem,
} from './types';
import { compileSlideBlueprint, SlideBlueprintInput } from './slides/slideComposer';

export interface RichTemplateDefinition extends TemplateItem {
  tags?: string[];
  accentLabel?: string;
  buildSheetData?: () => { activeSheetId: string; sheets: SheetData[] };
  buildSlideDeck?: () => {
    theme: SlideThemeId;
    aspectRatio: '16:9' | '4:3' | '16:10';
    slides: SlidePage[];
  };
}

function makeSheetResult(sheets: SheetData[], activeSheetId = sheets[0]?.id || 's1'): {
  activeSheetId: string;
  sheets: SheetData[];
} {
  return { activeSheetId, sheets };
}

function buildDeck(theme: SlideThemeId, blueprints: Omit<SlideBlueprintInput, 'theme'>[]): {
  theme: SlideThemeId;
  aspectRatio: '16:9';
  slides: SlidePage[];
} {
  return {
    theme,
    aspectRatio: '16:9',
    slides: blueprints.map((bp, i) =>
      compileSlideBlueprint({
        ...bp,
        theme,
        slideId: `tpl-sp-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
        elementIdPrefix: `tpl-el-${i + 1}`,
      })
    ),
  };
}

export const RICH_TEMPLATES: RichTemplateDefinition[] = [
  // =========================================================================
  // DOCUMENT TEMPLATES (6)
  // =========================================================================
  {
    id: 'tpl-doc-prd',
    title: 'Product Requirements Document (PRD)',
    type: 'doc',
    category: 'Engineering',
    badge: 'Popular',
    icon: 'FileText',
    tags: ['Product', 'Architecture', 'Specs'],
    description: 'Modular engineering specification with problem framing, user flows, latency SLAs, and milestone matrix.',
    previewSnippet: 'Executive Summary, Problem Statement, Technical Architecture, Acceptance Criteria & Rollout Plan.',
    content: `
      <h1>Product Requirements Document (PRD)</h1>
      <p><strong>Owner:</strong> Product &amp; Engineering &nbsp;|&nbsp; <strong>Status:</strong> In Review &nbsp;|&nbsp; <strong>Target Release:</strong> Q1 2026</p>
      <h2>1. Executive Summary &amp; Problem Statement</h2>
      <p>Capture the customer pain point backed by qualitative interviews and telemetry metrics. Focus on measurable workflow friction before proposing implementation details.</p>
      <h2>2. Goals &amp; Non-Goals</h2>
      <ul>
        <li><strong>Goal:</strong> Cut end-to-end task completion latency by 40% while maintaining strict zero-data-loss guarantees.</li>
        <li><strong>Goal:</strong> Provide keyboard-first navigation across all primary editing surfaces.</li>
        <li><strong>Non-Goal:</strong> Rewriting third-party webhook adapters in v1.</li>
      </ul>
      <h2>3. Milestones &amp; Success Metrics</h2>
      <table>
        <thead><tr><th>Milestone</th><th>Target Window</th><th>Success Metric</th><th>Owner</th></tr></thead>
        <tbody>
          <tr><td>Alpha Dogfooding</td><td>Weeks 1–3</td><td>Zero P0 regressions across 50 internal workspaces</td><td>Core Platform</td></tr>
          <tr><td>Private Beta</td><td>Weeks 4–6</td><td>&gt; 68% Day-14 retention &amp; &lt; 120ms p95 interaction</td><td>Product Eng</td></tr>
          <tr><td>General Availability</td><td>Week 8</td><td>Full telemetry &amp; enterprise SSO sign-off</td><td>GTM + Eng</td></tr>
        </tbody>
      </table>
      <h2>4. Risks &amp; Mitigations</h2>
      <p>Document backwards-compatibility migration paths, feature flag rollback switches, and observability alerts prior to launch.</p>
    `,
  },
  {
    id: 'tpl-doc-mbr',
    title: 'Executive Weekly Briefing / MBR',
    type: 'doc',
    category: 'Business',
    badge: 'Executive',
    icon: 'Briefcase',
    tags: ['Leadership', 'KPIs', 'Operations'],
    description: 'High-signal leadership update highlighting TL;DR outcomes, KPI scorecard, wins, blockers, and asks.',
    previewSnippet: 'TL;DR Snapshot, Scorecard Table, Strategic Wins, Customer Pulse & Executive Decisions.',
    content: `
      <h1>Executive Weekly Briefing</h1>
      <p><strong>Prepared by:</strong> Operations &amp; Strategy &nbsp;|&nbsp; <strong>Cadence:</strong> Weekly Leadership Review</p>
      <h2>TL;DR — Three High-Signal Takeaways</h2>
      <ul>
        <li><strong>Revenue Velocity:</strong> Net new ARR exceeded forecast by 14% driven by three enterprise expansions.</li>
        <li><strong>Platform Reliability:</strong> Core uptime held at 99.98% with p95 API latency down 18ms week-over-week.</li>
        <li><strong>Priority Decision Needed:</strong> Confirm EMEA hiring allocation for Q2 customer engineering.</li>
      </ul>
      <h2>Core Operating Scorecard</h2>
      <table>
        <thead><tr><th>Metric</th><th>Actual</th><th>Target</th><th>WoW Delta</th></tr></thead>
        <tbody>
          <tr><td>Monthly Recurring Revenue</td><td>$284,000</td><td>$265,000</td><td>+7.2%</td></tr>
          <tr><td>Weekly Active Workspaces</td><td>6,420</td><td>6,000</td><td>+4.8%</td></tr>
          <tr><td>Net Dollar Retention</td><td>126%</td><td>120%</td><td>+2 pts</td></tr>
        </tbody>
      </table>
      <h2>Blockers &amp; Leadership Asks</h2>
      <p>Finalize security compliance vendor sign-off by Thursday 17:00 UTC to unblock the Acme Corp annual contract.</p>
    `,
  },
  {
    id: 'tpl-doc-rfc',
    title: 'System Architecture & Security RFC',
    type: 'doc',
    category: 'Engineering',
    badge: 'Technical',
    icon: 'Shield',
    tags: ['Security', 'Backend', 'RFC'],
    description: 'Structured engineering RFC covering context, API contracts, zero-trust auth flow, failure modes, and rollout.',
    previewSnippet: 'Context, Proposed Architecture, Data Schema, Threat Model, SLA Budgets & Rollout Strategy.',
    content: `
      <h1>RFC-042: Zero-Trust Token &amp; Pipeline Architecture</h1>
      <p><strong>Author:</strong> Architecture Guild &nbsp;|&nbsp; <strong>Reviewers:</strong> Security, Infrastructure</p>
      <h2>1. Context &amp; Motivation</h2>
      <p>As workspace throughput scales past 100k events/min, service-to-service authentication requires short-lived cryptographic tokens with deterministic revocation.</p>
      <h2>2. Service Boundary &amp; SLA Targets</h2>
      <table>
        <thead><tr><th>Component</th><th>p99 Latency Budget</th><th>Availability</th><th>Isolation Tier</th></tr></thead>
        <tbody>
          <tr><td>Edge Gateway</td><td>&lt; 18ms</td><td>99.99%</td><td>Multi-Region Active</td></tr>
          <tr><td>Token Issuer</td><td>&lt; 12ms</td><td>99.99%</td><td>HSM-Backed</td></tr>
          <tr><td>Audit Pipeline</td><td>&lt; 250ms (async)</td><td>99.95%</td><td>Append-Only Log</td></tr>
        </tbody>
      </table>
      <h2>3. Security &amp; Failure Modes</h2>
      <ul>
        <li>Fail-closed verification when signing keys rotate outside the 15-minute grace window.</li>
        <li>Rate-limited token exchange endpoints with automated anomaly alerting.</li>
      </ul>
    `,
  },
  {
    id: 'tpl-doc-gtm',
    title: 'Go-To-Market Launch Playbook',
    type: 'doc',
    category: 'Marketing',
    badge: 'GTM',
    icon: 'Megaphone',
    tags: ['Launch', 'Growth', 'Messaging'],
    description: 'Cross-functional product launch blueprint covering ICP messaging, channel cadence, and launch-day checklist.',
    previewSnippet: 'Positioning Pillars, ICP Personas, Channel Rollout Calendar & Post-Launch Attribution.',
    content: `
      <h1>Go-To-Market Launch Playbook</h1>
      <h2>1. Core Positioning Statement</h2>
      <p>For fast-moving product and finance teams slowed down by fragmented files, Docium unifies documents, spreadsheets, and presentations inside an AI-native workspace.</p>
      <h2>2. Channel Rollout Matrix</h2>
      <table>
        <thead><tr><th>Channel</th><th>Asset</th><th>Timing</th><th>KPI Target</th></tr></thead>
        <tbody>
          <tr><td>Product Hunt &amp; Community</td><td>Interactive Demo + Launch Film</td><td>T-0 (08:00 PT)</td><td>2,500 trial signups</td></tr>
          <tr><td>Customer Lifecycle Email</td><td>Changelog + Migration Guide</td><td>T+1 Day</td><td>38% open / 11% CTR</td></tr>
          <tr><td>Partner Webinars</td><td>Live Enterprise Workflow Workshop</td><td>T+5 Days</td><td>150 qualified leads</td></tr>
        </tbody>
      </table>
      <h2>3. Launch Readiness Checklist</h2>
      <ul>
        <li>Verify pricing page checkout webhooks and onboarding empty states.</li>
        <li>Publish public help center walkthroughs and press kit assets.</li>
      </ul>
    `,
  },
  {
    id: 'tpl-doc-design',
    title: 'Design System & Token Specification',
    type: 'doc',
    category: 'Design',
    badge: 'Design',
    icon: 'Palette',
    tags: ['UI', 'Tokens', 'Accessibility'],
    description: 'Design engineering guide for color tokens, typographic scale, elevation radii, and WCAG contrast rules.',
    previewSnippet: 'Semantic Surface Tokens, Typography Scale, Interactive States & Accessibility Checklist.',
    content: `
      <h1>Design System &amp; Token Specification</h1>
      <h2>1. Semantic Color Architecture</h2>
      <p>Every surface pairs foreground ink with tested background tokens to preserve at least 4.5:1 body contrast across Light and Dark themes.</p>
      <table>
        <thead><tr><th>Token</th><th>Light Value</th><th>Dark Value</th><th>Intended Role</th></tr></thead>
        <tbody>
          <tr><td>--surface</td><td>#FFFFFF</td><td>#131715</td><td>Primary card &amp; workspace canvas</td></tr>
          <tr><td>--primary</td><td>#245C45</td><td>#34D399</td><td>Primary actions &amp; active navigation</td></tr>
          <tr><td>--border</td><td>#E2E8F0</td><td>#26302B</td><td>1px structural hairline dividers</td></tr>
        </tbody>
      </table>
      <h2>2. Motion &amp; Elevation Principles</h2>
      <ul>
        <li>Prefer crisp 160–220ms cubic-bezier ease-out transitions over heavy spring bounces.</li>
        <li>Keep border radii harmonious: 8px controls, 12–16px cards, pill badges cleanly hugging labels.</li>
      </ul>
    `,
  },
  {
    id: 'tpl-doc-research',
    title: 'Academic Research & Literature Synthesis',
    type: 'doc',
    category: 'Personal',
    badge: 'Academic',
    icon: 'BookOpen',
    tags: ['Research', 'Citations', 'Paper'],
    description: 'Publication-ready structure for literature synthesis, methodology, comparative taxonomy, and references.',
    previewSnippet: 'Abstract, Research Questions, Comparative Literature Matrix, Methodology & Bibliography.',
    content: `
      <h1>Research Synthesis: Adaptive Retrieval in Long-Context Workspaces</h1>
      <h2>Abstract</h2>
      <p>This study evaluates hybrid semantic-lexical retrieval strategies for grounded synthesis across heterogeneous documents, tables, and visual slides.</p>
      <h2>Comparative Literature Matrix</h2>
      <table>
        <thead><tr><th>Study / Baseline</th><th>Architecture</th><th>Key Finding</th><th>Limitation</th></tr></thead>
        <tbody>
          <tr><td>Dense Bi-Encoder (2024)</td><td>768-d embeddings</td><td>Strong semantic recall</td><td>Misses exact identifiers</td></tr>
          <tr><td>Hybrid BM25 + Vector (2026)</td><td>Reciprocal Rank Fusion</td><td>+19% citation precision</td><td>Higher index footprint</td></tr>
        </tbody>
      </table>
      <h2>Methodology &amp; Evaluation Protocol</h2>
      <p>All benchmarks report Mean Reciprocal Rank (MRR@10), grounded faithfulness score, and median end-to-end query latency.</p>
    `,
  },

  // =========================================================================
  // SPREADSHEET TEMPLATES (5) — REAL MULTI-TAB WORKBOOKS & LIVE FORMULAS
  // =========================================================================
  {
    id: 'tpl-sheet-saas-financial',
    title: 'SaaS Financial Model & ARR Forecast',
    type: 'sheet',
    category: 'Business',
    badge: 'Formulas',
    icon: 'Table',
    tags: ['Finance', 'ARR', 'Forecast'],
    description: 'Multi-tab SaaS projection workbook with dynamic quarterly SUM, MAX, Margin %, and Headcount OpEx formulas.',
    previewSnippet: 'Tabs: Revenue Forecast + Headcount & OpEx | Live Excel =SUM, =MAX, Margin % formulas.',
    content: 'tpl-sheet-saas-financial',
    buildSheetData: () => makeSheetResult([
        {
          id: 's1',
          name: 'Revenue Forecast',
          rowCount: 40,
          colCount: 16,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 220 }, B: { width: 120 }, C: { width: 120 }, D: { width: 120 }, E: { width: 120 }, F: { width: 140 } },
          cells: {
            A1: { value: 'SaaS Metric', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B1: { value: 'Q1 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Q2 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Q3 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Q4 2026', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            F1: { value: 'FY 2026 Total', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Paying Customers', bold: true },
            B2: { value: '185', format: 'number' },
            C2: { value: '290', format: 'number' },
            D2: { value: '430', format: 'number' },
            E2: { value: '620', format: 'number' },
            F2: { value: '=MAX(B2:E2)', format: 'number', bold: true, bg: '#F0F7F4' },
            A3: { value: 'Quarterly Subscription Revenue', bold: true },
            B3: { value: '240500', format: 'currency' },
            C3: { value: '382800', format: 'currency' },
            D3: { value: '580500', format: 'currency' },
            E3: { value: '868000', format: 'currency' },
            F3: { value: '=SUM(B3:E3)', format: 'currency', bold: true, bg: '#F0F7F4' },
            A4: { value: 'COGS & Cloud Compute' },
            B4: { value: '31200', format: 'currency' },
            C4: { value: '46500', format: 'currency' },
            D4: { value: '68400', format: 'currency' },
            E4: { value: '95200', format: 'currency' },
            F4: { value: '=SUM(B4:E4)', format: 'currency', bold: true, bg: '#F0F7F4' },
            A5: { value: 'Gross Profit', bold: true },
            B5: { value: '=B3-B4', format: 'currency', bold: true },
            C5: { value: '=C3-C4', format: 'currency', bold: true },
            D5: { value: '=D3-D4', format: 'currency', bold: true },
            E5: { value: '=E3-E4', format: 'currency', bold: true },
            F5: { value: '=SUM(B5:E5)', format: 'currency', bold: true, bg: '#E6F4EE' },
            A6: { value: 'Gross Margin (%)', bold: true },
            B6: { value: '=B5/B3', format: 'percent', bold: true },
            C6: { value: '=C5/C3', format: 'percent', bold: true },
            D6: { value: '=D5/D3', format: 'percent', bold: true },
            E6: { value: '=E5/E3', format: 'percent', bold: true },
            F6: { value: '=F5/F3', format: 'percent', bold: true, bg: '#E6F4EE' },
            A7: { value: 'Operating Expenses' },
            B7: { value: '195000', format: 'currency' },
            C7: { value: '245000', format: 'currency' },
            D7: { value: '310000', format: 'currency' },
            E7: { value: '380000', format: 'currency' },
            F7: { value: '=SUM(B7:E7)', format: 'currency', bold: true, bg: '#F0F7F4' },
            A8: { value: 'Net Operating Income (EBITDA)', bold: true },
            B8: { value: '=B5-B7', format: 'currency', bold: true },
            C8: { value: '=C5-C7', format: 'currency', bold: true },
            D8: { value: '=D5-D7', format: 'currency', bold: true },
            E8: { value: '=E5-E7', format: 'currency', bold: true },
            F8: { value: '=SUM(B8:E8)', format: 'currency', bold: true, bg: '#E6F4EE' },
          },
          charts: [
            {
              id: 'chart-arr-1',
              type: 'bar',
              title: 'Quarterly Revenue vs Gross Profit',
              dataRange: 'A1:E5',
              x: 40,
              y: 260,
              width: 520,
              height: 270,
            },
          ],
        },
        {
          id: 's2',
          name: 'Headcount & OpEx',
          rowCount: 30,
          colCount: 12,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 190 }, B: { width: 110 }, C: { width: 145 }, D: { width: 150 } },
          cells: {
            A1: { value: 'Department', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B1: { value: 'Headcount', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Avg Monthly Cost', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Annual Run Rate', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Engineering' },
            B2: { value: '12', format: 'number' },
            C2: { value: '12500', format: 'currency' },
            D2: { value: '=B2*C2*12', format: 'currency' },
            A3: { value: 'Product & Design' },
            B3: { value: '4', format: 'number' },
            C3: { value: '11500', format: 'currency' },
            D3: { value: '=B3*C3*12', format: 'currency' },
            A4: { value: 'Sales & Marketing' },
            B4: { value: '6', format: 'number' },
            C4: { value: '10200', format: 'currency' },
            D4: { value: '=B4*C4*12', format: 'currency' },
            A5: { value: 'Total Team', bold: true, bg: '#F0F7F4' },
            B5: { value: '=SUM(B2:B4)', format: 'number', bold: true, bg: '#F0F7F4' },
            C5: { value: '=AVERAGE(C2:C4)', format: 'currency', bold: true, bg: '#F0F7F4' },
            D5: { value: '=SUM(D2:D4)', format: 'currency', bold: true, bg: '#E6F4EE' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-runway',
    title: 'Startup Cash Flow & Runway Tracker',
    type: 'sheet',
    category: 'Business',
    badge: 'Runway',
    icon: 'TrendingUp',
    tags: ['Cash Flow', 'Startup', 'Treasury'],
    description: 'Track starting cash, monthly inflows, operating burn, ending balance, and runway alert status.',
    previewSnippet: 'Ending Cash, Net Burn Rate, Average Monthly Outflow & =IF() Runway Health formulas.',
    content: 'tpl-sheet-runway',
    buildSheetData: () => makeSheetResult([
        {
          id: 's1',
          name: 'Monthly Runway',
          rowCount: 35,
          colCount: 12,
          frozenPanes: { row: 1, col: 1 },
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 160 }, B: { width: 130 }, C: { width: 130 }, D: { width: 130 }, E: { width: 130 }, F: { width: 160 } },
          cells: {
            A1: { value: 'Month', bold: true, bg: '#0F172A', color: '#FFFFFF' },
            B1: { value: 'Starting Cash', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Cash Inflow', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Operating Burn', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Ending Cash', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            F1: { value: 'Net Monthly Delta', bold: true, bg: '#0F172A', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Jan 2026' },
            B2: { value: '2400000', format: 'currency' },
            C2: { value: '82000', format: 'currency' },
            D2: { value: '148000', format: 'currency' },
            E2: { value: '=B2+C2-D2', format: 'currency', bold: true },
            F2: { value: '=C2-D2', format: 'currency' },
            A3: { value: 'Feb 2026' },
            B3: { value: '=E2', format: 'currency' },
            C3: { value: '96000', format: 'currency' },
            D3: { value: '150000', format: 'currency' },
            E3: { value: '=B3+C3-D3', format: 'currency', bold: true },
            F3: { value: '=C3-D3', format: 'currency' },
            A4: { value: 'Mar 2026' },
            B4: { value: '=E3', format: 'currency' },
            C4: { value: '115000', format: 'currency' },
            D4: { value: '152000', format: 'currency' },
            E4: { value: '=B4+C4-D4', format: 'currency', bold: true },
            F4: { value: '=C4-D4', format: 'currency' },
            A5: { value: 'Apr 2026' },
            B5: { value: '=E4', format: 'currency' },
            C5: { value: '134000', format: 'currency' },
            D5: { value: '154000', format: 'currency' },
            E5: { value: '=B5+C5-D5', format: 'currency', bold: true },
            F5: { value: '=C5-D5', format: 'currency' },
            A7: { value: 'Avg Net Monthly Burn', bold: true, bg: '#F1F5F9' },
            B7: { value: '=AVERAGE(F2:F5)', format: 'currency', bold: true, bg: '#F1F5F9' },
            A8: { value: 'Latest Cash Reserve', bold: true, bg: '#F1F5F9' },
            B8: { value: '=E5', format: 'currency', bold: true, bg: '#F1F5F9' },
            A9: { value: 'Treasury Status', bold: true, bg: '#E0F2FE' },
            B9: { value: '=IF(E5>1500000,"Healthy (>18m Runway)","Review Burn")', bold: true, bg: '#E0F2FE' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-marketing-roi',
    title: 'Marketing Campaign & ROAS Matrix',
    type: 'sheet',
    category: 'Marketing',
    badge: 'Growth',
    icon: 'BarChart3',
    tags: ['ROAS', 'Paid Media', 'Attribution'],
    description: 'Compare paid & organic channels side by side with automated CPA, Conversion %, and ROAS formulas.',
    previewSnippet: 'Spend, Leads, Closed Won Revenue, Automated CPA & ROAS calculations per channel.',
    content: 'tpl-sheet-marketing-roi',
    buildSheetData: () => makeSheetResult([
        {
          id: 's1',
          name: 'Channel Performance',
          rowCount: 30,
          colCount: 12,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 195 }, B: { width: 110 }, C: { width: 110 }, D: { width: 115 }, E: { width: 135 }, F: { width: 110 }, G: { width: 100 } },
          cells: {
            A1: { value: 'Acquisition Channel', bold: true, bg: '#312E81', color: '#FFFFFF' },
            B1: { value: 'Ad Spend', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Signups', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Paid Customers', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            E1: { value: 'Attributed ARR', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            F1: { value: 'CAC ($)', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            G1: { value: 'ROAS (x)', bold: true, bg: '#312E81', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Google Search Ads' },
            B2: { value: '18500', format: 'currency' },
            C2: { value: '940', format: 'number' },
            D2: { value: '52', format: 'number' },
            E2: { value: '74880', format: 'currency' },
            F2: { value: '=B2/D2', format: 'currency' },
            G2: { value: '=ROUND(E2/B2,2)', format: 'number', bold: true },
            A3: { value: 'LinkedIn Executive' },
            B3: { value: '24000', format: 'currency' },
            C3: { value: '410', format: 'number' },
            D3: { value: '38', format: 'number' },
            E3: { value: '83600', format: 'currency' },
            F3: { value: '=B3/D3', format: 'currency' },
            G3: { value: '=ROUND(E3/B3,2)', format: 'number', bold: true },
            A4: { value: 'Organic SEO & Content' },
            B4: { value: '6200', format: 'currency' },
            C4: { value: '1650', format: 'number' },
            D4: { value: '79', format: 'number' },
            E4: { value: '94800', format: 'currency' },
            F4: { value: '=B4/D4', format: 'currency' },
            G4: { value: '=ROUND(E4/B4,2)', format: 'number', bold: true },
            A5: { value: 'Partner Co-Marketing' },
            B5: { value: '9500', format: 'currency' },
            C5: { value: '520', format: 'number' },
            D5: { value: '31', format: 'number' },
            E5: { value: '49600', format: 'currency' },
            F5: { value: '=B5/D5', format: 'currency' },
            G5: { value: '=ROUND(E5/B5,2)', format: 'number', bold: true },
            A6: { value: 'Portfolio Total', bold: true, bg: '#EEF2FF' },
            B6: { value: '=SUM(B2:B5)', format: 'currency', bold: true, bg: '#EEF2FF' },
            C6: { value: '=SUM(C2:C5)', format: 'number', bold: true, bg: '#EEF2FF' },
            D6: { value: '=SUM(D2:D5)', format: 'number', bold: true, bg: '#EEF2FF' },
            E6: { value: '=SUM(E2:E5)', format: 'currency', bold: true, bg: '#EEF2FF' },
            F6: { value: '=B6/D6', format: 'currency', bold: true, bg: '#EEF2FF' },
            G6: { value: '=ROUND(E6/B6,2)', format: 'number', bold: true, bg: '#E0E7FF' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-sprint',
    title: 'Engineering Sprint & Velocity Planner',
    type: 'sheet',
    category: 'Engineering',
    badge: 'Agile',
    icon: 'Layers',
    tags: ['Sprint', 'Velocity', 'Roadmap'],
    description: 'Track deliverables, owners, story points, completion % and sprint capacity rollup.',
    previewSnippet: 'Epic, Owner, Story Points, Status, Completed Points & Sprint Velocity %.',
    content: 'tpl-sheet-sprint',
    buildSheetData: () => makeSheetResult([
        {
          id: 's1',
          name: 'Sprint 24 Backlog',
          rowCount: 30,
          colCount: 10,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 260 }, B: { width: 120 }, C: { width: 110 }, D: { width: 115 }, E: { width: 115 } },
          cells: {
            A1: { value: 'Deliverable / Story', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            B1: { value: 'Owner', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            C1: { value: 'Points', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Status', bold: true, bg: '#1E4D3A', color: '#FFFFFF' },
            E1: { value: 'Burned Pts', bold: true, bg: '#1E4D3A', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Zero-downtime OAuth token rotation' },
            B2: { value: 'Marcus' },
            C2: { value: '8', format: 'number' },
            D2: { value: 'Done' },
            E2: { value: '=IF(D2="Done",C2,0)', format: 'number' },
            A3: { value: 'Slide blueprint dark chart theme parity' },
            B3: { value: 'Elena' },
            C3: { value: '5', format: 'number' },
            D3: { value: 'Done' },
            E3: { value: '=IF(D3="Done",C3,0)', format: 'number' },
            A4: { value: 'Grid virtualizer auto-fit stabilization' },
            B4: { value: 'Sarah' },
            C4: { value: '8', format: 'number' },
            D4: { value: 'In Review' },
            E4: { value: '=IF(D4="Done",C4,0)', format: 'number' },
            A5: { value: 'Batch undo snapshot compression' },
            B5: { value: 'Alex' },
            C5: { value: '5', format: 'number' },
            D5: { value: 'In Progress' },
            E5: { value: '=IF(D5="Done",C5,0)', format: 'number' },
            A7: { value: 'Total Sprint Points', bold: true, bg: '#F0F7F4' },
            B7: { value: '' },
            C7: { value: '=SUM(C2:C5)', format: 'number', bold: true, bg: '#F0F7F4' },
            D7: { value: 'Completion %', bold: true, bg: '#F0F7F4' },
            E7: { value: '=SUM(E2:E5)/C7', format: 'percent', bold: true, bg: '#E6F4EE' },
          },
        },
      ]),
  },
  {
    id: 'tpl-sheet-personal-budget',
    title: 'Personal Monthly Budget & Savings',
    type: 'sheet',
    category: 'Personal',
    badge: 'Personal',
    icon: 'DollarSign',
    tags: ['Budget', 'Savings', 'Variance'],
    description: 'Clean monthly budget sheet comparing Planned vs Actual spend with automatic savings rate tracking.',
    previewSnippet: 'Category, Planned Budget, Actual Spend, Variance ($), Utilization % & Net Savings Rate.',
    content: 'tpl-sheet-personal-budget',
    buildSheetData: () => makeSheetResult([
        {
          id: 's1',
          name: 'Monthly Budget',
          rowCount: 30,
          colCount: 10,
          gridlinesVisible: true,
          headingsVisible: true,
          colProps: { A: { width: 200 }, B: { width: 130 }, C: { width: 130 }, D: { width: 130 }, E: { width: 120 } },
          cells: {
            A1: { value: 'Budget Category', bold: true, bg: '#245C45', color: '#FFFFFF' },
            B1: { value: 'Planned ($)', bold: true, bg: '#245C45', color: '#FFFFFF', align: 'right' },
            C1: { value: 'Actual ($)', bold: true, bg: '#245C45', color: '#FFFFFF', align: 'right' },
            D1: { value: 'Variance ($)', bold: true, bg: '#245C45', color: '#FFFFFF', align: 'right' },
            E1: { value: '% Used', bold: true, bg: '#245C45', color: '#FFFFFF', align: 'right' },
            A2: { value: 'Housing & Utilities' },
            B2: { value: '2200', format: 'currency' },
            C2: { value: '2140', format: 'currency' },
            D2: { value: '=B2-C2', format: 'currency' },
            E2: { value: '=C2/B2', format: 'percent' },
            A3: { value: 'Groceries & Dining' },
            B3: { value: '750', format: 'currency' },
            C3: { value: '690', format: 'currency' },
            D3: { value: '=B3-C3', format: 'currency' },
            E3: { value: '=C3/B3', format: 'percent' },
            A4: { value: 'Transit & Subscriptions' },
            B4: { value: '420', format: 'currency' },
            C4: { value: '395', format: 'currency' },
            D4: { value: '=B4-C4', format: 'currency' },
            E4: { value: '=C4/B4', format: 'percent' },
            A5: { value: 'Index Fund Investing' },
            B5: { value: '1500', format: 'currency' },
            C5: { value: '1650', format: 'currency' },
            D5: { value: '=B5-C5', format: 'currency' },
            E5: { value: '=C5/B5', format: 'percent' },
            A6: { value: 'Total Allocation', bold: true, bg: '#F0F7F4' },
            B6: { value: '=SUM(B2:B5)', format: 'currency', bold: true, bg: '#F0F7F4' },
            C6: { value: '=SUM(C2:C5)', format: 'currency', bold: true, bg: '#F0F7F4' },
            D6: { value: '=SUM(D2:D5)', format: 'currency', bold: true, bg: '#E6F4EE' },
            E6: { value: '=C6/B6', format: 'percent', bold: true, bg: '#E6F4EE' },
          },
        },
      ]),
  },

  // =========================================================================
  // PRESENTATION TEMPLATES (5) — FULL SEMANTIC MULTI-SLIDE DECKS
  // =========================================================================
  {
    id: 'tpl-slide-pitch',
    title: 'Series A Investor Pitch Deck',
    type: 'slide',
    category: 'Business',
    badge: '6 Slides • Midnight',
    icon: 'Presentation',
    tags: ['Pitch', 'Fundraising', 'KPIs'],
    description: '6-slide dark-theme investor narrative featuring hero cover, KPI traction dashboard, Bento moat, roadmap, and ask.',
    previewSnippet: 'Cover Hero -> Traction KPIs & Chart -> Product Bento -> Roadmap -> Unit Economics -> Series A Ask.',
    content: 'tpl-slide-pitch',
    buildSlideDeck: () =>
      buildDeck('midnight_slate', [
        {
          archetype: 'hero_cinematic',
          eyebrow: 'SERIES A INVESTOR BRIEF',
          title: 'The Unified Intelligence OS for Modern Knowledge Teams',
          subtitle: 'Replacing fragmented docs, spreadsheets, and slide tools inside one real-time AI workspace.',
          metadata: 'Confidential Investor Presentation • 2026',
          animationPreset: 'cinematic_reveal',
          transition: 'fade',
          notes: 'Open with the fragmentation cost across modern enterprise workflows before showing traction.',
        },
        {
          archetype: 'kpi_dashboard',
          eyebrow: 'TRACTION & VELOCITY',
          title: 'Breakout Enterprise Adoption Across Core Verticals',
          subtitle: '12-month compounding growth fueled by self-serve teams expanding org-wide.',
          metrics: [
            { value: '$4.8M', label: 'Annual Recurring Revenue', badge: '+185% YoY' },
            { value: '134%', label: 'Net Dollar Retention', badge: 'Top Decile' },
            { value: '14.2K', label: 'Active Workspaces', badge: '+42% QoQ' },
            { value: '< 4 mo', label: 'CAC Payback Period' },
          ],
          chart: {
            chartType: 'bar',
            title: 'ARR Progression ($M)',
            categories: ['Q1', 'Q2', 'Q3', 'Q4'],
            series: [{ name: 'ARR ($M)', values: [1.4, 2.3, 3.4, 4.8] }],
          },
          animationPreset: 'data_build',
          transition: 'morph',
          notes: 'Highlight net dollar retention holding above 130% across mid-market cohorts.',
        },
        {
          archetype: 'bento_grid',
          eyebrow: 'DEFENSIBLE MOAT',
          title: 'Built Native-First Around Structured Document Engines',
          subtitle: 'Why thin chat wrappers cannot replicate deterministic formatting, formula, and slide engines.',
          items: [
            {
              eyebrow: 'ENGINE 01',
              title: 'Deterministic Native Output',
              body: 'Real OOXML .pptx, multi-sheet formula .xlsx, and typographic .docx exports.',
              badge: 'Zero Lock-In',
            },
            {
              eyebrow: 'ENGINE 02',
              title: 'Multi-Source Citations',
              body: 'Every AI claim stays anchored to verified workspace PDFs, sheets, and datasets.',
            },
            {
              eyebrow: 'ENGINE 03',
              title: 'Enterprise Privacy',
              body: 'BYOK cloud providers plus local models.',
            },
            {
              eyebrow: 'ENGINE 04',
              title: 'Sub-50ms Canvas',
              body: 'Local-first state with instant undo.',
            },
          ],
          animationPreset: 'stagger_cards',
          transition: 'morph',
        },
        {
          archetype: 'timeline_roadmap',
          eyebrow: 'PRODUCT HORIZON',
          title: '2026–2027 Expansion Milestones',
          milestones: [
            { date: 'Q1 2026', title: 'Semantic Slides', detail: '11-archetype designer deck engine & PPTX fidelity' },
            { date: 'Q2 2026', title: 'Team Sync', detail: 'CRDT multiplayer workspaces & audit logs' },
            { date: 'Q3 2026', title: 'Workflow Agents', detail: 'Autonomous scheduled executive reporting' },
            { date: 'Q4 2026', title: 'Enterprise Cloud', detail: 'SOC2 Type II, VPC peering & SSO' },
          ],
          transition: 'push',
        },
        {
          archetype: 'data_table_spotlight',
          eyebrow: 'FINANCIAL EFFICIENCY',
          title: 'Unit Economics & Cohort Benchmark Comparison',
          table: {
            rows: [
              ['Cohort Segment', 'ACV', 'Gross Margin', '12m Retention'],
              ['Self-Serve Teams', '$1,440', '84%', '112%'],
              ['Mid-Market', '$18,500', '86%', '129%'],
              ['Enterprise', '$64,000', '88%', '141%'],
            ],
          },
          metrics: [
            { value: '86%', label: 'Blended Gross Margin' },
            { value: '6.8x', label: 'LTV : CAC Ratio' },
            { value: '$18M', label: 'Series A Target Raise' },
          ],
          transition: 'fade',
        },
        {
          archetype: 'closing_cta',
          eyebrow: 'SERIES A PARTNERING',
          title: 'Building the Standard Operating Surface for AI Work',
          subtitle: 'Thank you — let us walk through live customer telemetry and Q2 product demos.',
          ctaText: 'founders@docium.workspace • Q&A',
          animationPreset: 'cinematic_reveal',
          transition: 'fade',
        },
      ]),
  },
  {
    id: 'tpl-slide-qbr',
    title: 'Quarterly Business Review (QBR)',
    type: 'slide',
    category: 'Business',
    badge: '5 Slides • Emerald',
    icon: 'BarChart3',
    tags: ['QBR', 'Executive', 'Revenue'],
    description: 'Clean executive green-and-ivory QBR deck with KPI dashboard, competitive comparison, regional breakdown, and next steps.',
    previewSnippet: 'Executive Cover -> Q4 Scorecard -> Wins vs Gaps -> Regional Table -> Next Quarter Bets.',
    content: 'tpl-slide-qbr',
    buildSlideDeck: () =>
      buildDeck('docium_emerald', [
        {
          archetype: 'hero_split',
          eyebrow: 'QUARTERLY BUSINESS REVIEW',
          title: 'Q4 Performance, Customer Impact & 2026 Priorities',
          subtitle: 'A structured review of revenue execution, product velocity, and strategic investments.',
          metrics: [
            { value: '114%', label: 'Quota Attainment' },
            { value: '98.4%', label: 'CSAT Score' },
          ],
          animationPreset: 'cinematic_reveal',
          transition: 'fade',
        },
        {
          archetype: 'kpi_dashboard',
          eyebrow: 'Q4 SCORECARD',
          title: 'Key Operating Outcomes Against Quarterly Plan',
          metrics: [
            { value: '$3.2M', label: 'Net New Bookings', badge: '+24% vs Plan' },
            { value: '94%', label: 'Gross Renewal Rate' },
            { value: '412', label: 'Enterprise Pilots' },
          ],
          chart: {
            chartType: 'line',
            title: 'Monthly Active Seats (Thousands)',
            categories: ['Sep', 'Oct', 'Nov', 'Dec'],
            series: [{ name: 'Active Seats (k)', values: [38, 46, 55, 67] }],
          },
          animationPreset: 'data_build',
          transition: 'morph',
        },
        {
          archetype: 'comparison_cards',
          eyebrow: 'EXECUTION RETROSPECTIVE',
          title: 'What Accelerated Growth vs Areas to Tighten',
          items: [
            {
              eyebrow: 'TAILWINDS',
              title: 'Strongest Leverage Points',
              bullets: [
                'Multi-format workspace consolidation cut customer tool spend 35%.',
                'Executive templates shortened onboarding time from 9 days to 48 hours.',
                'Zero-churn among top 25 enterprise accounts.',
              ],
              badge: 'Outperformed',
            },
            {
              eyebrow: 'FOCUS AREAS',
              title: 'Q1 Operational Upgrades',
              bullets: [
                'Automate security questionnaire responses for EU prospects.',
                'Expand solutions engineering coverage in EMEA & APAC.',
                'Ship granular role permissions for finance reviewers.',
              ],
              badge: 'In Progress',
            },
          ],
          transition: 'morph',
        },
        {
          archetype: 'data_table_spotlight',
          eyebrow: 'REGIONAL BREAKDOWN',
          title: 'Pipeline & Expansion Contribution by Theater',
          table: {
            rows: [
              ['Region', 'Q4 Bookings', 'Pipeline Coverage', 'YoY Growth'],
              ['North America', '$1.95M', '3.8x', '+54%'],
              ['EMEA', '$0.82M', '3.2x', '+71%'],
              ['APAC', '$0.43M', '2.9x', '+48%'],
            ],
          },
          transition: 'push',
        },
        {
          archetype: 'closing_cta',
          eyebrow: 'Q1 EXECUTION COMMITMENT',
          title: 'Focused on Speed, Craft, and Customer Outcomes',
          subtitle: 'Thank you to every engineering, design, and field team driving Q4 results.',
          ctaText: 'Q1 Kickoff • Leadership Alignment',
          transition: 'fade',
        },
      ]),
  },
  {
    id: 'tpl-slide-launch',
    title: 'Product Launch & GTM Keynote',
    type: 'slide',
    category: 'Marketing',
    badge: '5 Slides • Indigo',
    icon: 'Sparkles',
    tags: ['Launch', 'Keynote', 'GTM'],
    description: 'High-contrast Royal Indigo product keynote featuring launch flow, Bento capabilities, pull-quote, and CTA.',
    previewSnippet: 'Keynote Title -> 4-Step User Flow -> Bento Highlights -> Customer Quote -> Launch CTA.',
    content: 'tpl-slide-launch',
    buildSlideDeck: () =>
      buildDeck('royal_indigo', [
        {
          archetype: 'hero_cinematic',
          eyebrow: 'SPRING LAUNCH 2026',
          title: 'Introducing Docium 2.0: Work at the Speed of Thought',
          subtitle: 'Unified authoring across documents, models, and executive presentations — powered by deep context.',
          ctaText: 'Available Today Worldwide',
          animationPreset: 'cinematic_reveal',
          transition: 'fade',
        },
        {
          archetype: 'process_steps',
          eyebrow: 'THE WORKFLOW',
          title: 'From Raw Research to Board-Ready Output in 4 Steps',
          items: [
            { eyebrow: '01 · INGEST', title: 'Drop Sources', body: 'Upload PDFs, spreadsheets, or research URLs once.' },
            { eyebrow: '02 · SYNTHESIZE', title: 'Verify Facts', body: 'AI cross-checks claims and extracts live numbers.' },
            { eyebrow: '03 · COMPOSE', title: 'Design Native', body: 'Semantic layouts compile crisp docs, sheets & decks.' },
            { eyebrow: '04 · SHIP', title: 'Export Anywhere', body: 'One-click .pptx, .xlsx, .docx, and Retina PDF.' },
          ],
          transition: 'morph',
        },
        {
          archetype: 'bento_grid',
          eyebrow: 'WHAT IS NEW',
          title: 'Crafted for Teams Who Care About Visual Rigor',
          items: [
            {
              eyebrow: 'GAMMA-CLASS SLIDES',
              title: 'Semantic Layout Compiler',
              body: 'No brittle placeholder boxes. Every slide enforces contrast, alignment, and hierarchy.',
            },
            {
              eyebrow: 'FAST ENGINE',
              title: 'Excel-Compatible Sheets',
              body: 'Instant formula recalculation, pivot logic, and dynamic charting.',
            },
            { eyebrow: 'FIDELITY', title: 'True A4 Pagination', body: 'Live Word-matched print layout.' },
            { eyebrow: 'CONTROL', title: '1-Click Undo', body: 'Atomic batch rollback safety.' },
          ],
          transition: 'morph',
        },
        {
          archetype: 'quote_impact',
          eyebrow: 'EARLY CUSTOMER VOICE',
          title: 'Docium cut our weekly executive deck and financial memo preparation from 6 hours down to 25 minutes — with better design consistency.',
          quoteAuthor: 'VP of Strategy, Beta Design Partner',
          transition: 'fade',
        },
        {
          archetype: 'closing_cta',
          eyebrow: 'TRY DOCIUM 2.0',
          title: 'Create Your Next Presentation in Minutes',
          subtitle: 'Start from curated templates or generate a custom workspace directly from your source files.',
          ctaText: 'Launch New Workspace',
          transition: 'fade',
        },
      ]),
  },
  {
    id: 'tpl-slide-architecture',
    title: 'Technical Architecture & System Review',
    type: 'slide',
    category: 'Engineering',
    badge: '5 Slides • Amber',
    icon: 'Layers',
    tags: ['System Design', 'Architecture', 'Infra'],
    description: 'Dark Amber engineering review deck with system tiers, request pipeline, SLA comparison, and migration roadmap.',
    previewSnippet: 'Design Brief -> Bento Architecture -> Request Pipeline -> Tradeoff Matrix -> Rollout Timeline.',
    content: 'tpl-slide-architecture',
    buildSlideDeck: () =>
      buildDeck('amber_horizon', [
        {
          archetype: 'hero_split',
          eyebrow: 'ARCHITECTURE REVIEW',
          title: 'Distributed Real-Time State & Edge Inference Pipeline',
          subtitle: 'Zero-downtime evolution toward multi-region active replication and sub-30ms reads.',
          metrics: [
            { value: '14ms', label: 'p50 Read Latency' },
            { value: '99.99%', label: 'Target SLA' },
          ],
          transition: 'fade',
        },
        {
          archetype: 'bento_grid',
          eyebrow: 'CORE TOPOLOGY',
          title: 'Four Decoupled Layers Built for Fault Isolation',
          items: [
            {
              eyebrow: 'INGRESS',
              title: 'Edge Auth & Routing Mesh',
              body: 'Validates JWT session claims at the perimeter and pins sticky workspace routes.',
            },
            {
              eyebrow: 'EXECUTION',
              title: 'Idempotent Tool Workers',
              body: 'Deterministic mutations with shadow-state reconciliation before UI commit.',
            },
            { eyebrow: 'STORAGE', title: 'Hot Cache', body: 'In-memory active snapshot.' },
            { eyebrow: 'AUDIT', title: 'Event Ledger', body: 'Immutable trace history.' },
          ],
          transition: 'morph',
        },
        {
          archetype: 'process_steps',
          eyebrow: 'DATA FLOW',
          title: 'End-to-End Request Execution Lifecycle',
          items: [
            { eyebrow: 'STAGE 1', title: 'Validate Input', body: 'Schema check + tenant capability verification.' },
            { eyebrow: 'STAGE 2', title: 'Mutate Shadow', body: 'Run deterministic transform cleanly in memory.' },
            { eyebrow: 'STAGE 3', title: 'Stream Delta', body: 'Emit atomic UI patch over persistent SSE.' },
            { eyebrow: 'STAGE 4', title: 'Checkpoint', body: 'Compact undo snapshot asynchronously.' },
          ],
          transition: 'push',
        },
        {
          archetype: 'comparison_cards',
          eyebrow: 'TRADEOFF ANALYSIS',
          title: 'Evaluating Replication Topologies',
          items: [
            {
              eyebrow: 'OPTION A · SELECTED',
              title: 'Regional Primary + Edge Read Replicas',
              bullets: [
                'Sub-20ms read path globally.',
                'Strict linearizable writes without split-brain conflict.',
                'Simple operational failover in under 15 seconds.',
              ],
              badge: 'Recommended',
            },
            {
              eyebrow: 'OPTION B',
              title: 'Multi-Master Active-Active Everywhere',
              bullets: [
                'Requires heavy distributed locking for tabular cells.',
                'Higher p99 write tail latency across cross-ocean hops.',
                'Deferred until global enterprise customer demand warrants it.',
              ],
            },
          ],
          transition: 'morph',
        },
        {
          archetype: 'timeline_roadmap',
          eyebrow: 'MIGRATION PLAN',
          title: 'Phased Rollout Without Customer Disruption',
          milestones: [
            { date: 'Phase 1', title: 'Shadow Reads', detail: 'Compare replica parity silently at 10% traffic' },
            { date: 'Phase 2', title: 'Canary Tenants', detail: 'Migrate opt-in workspaces with instant rollback' },
            { date: 'Phase 3', title: '100% Cutover', detail: 'Promote edge reads globally & archive legacy queue' },
          ],
          transition: 'fade',
        },
      ]),
  },
  {
    id: 'tpl-slide-editorial',
    title: 'Design Studio & Brand Strategy',
    type: 'slide',
    category: 'Design',
    badge: '5 Slides • Editorial',
    icon: 'Palette',
    tags: ['Brand', 'Storytelling', 'Design'],
    description: 'Warm serif editorial deck crafted for brand narratives, design critiques, and creative case studies.',
    previewSnippet: 'Editorial Cover -> Creative Principles Bento -> Before/After Comparison -> Quote -> Studio Closing.',
    content: 'tpl-slide-editorial',
    buildSlideDeck: () =>
      buildDeck('warm_editorial', [
        {
          archetype: 'hero_split',
          eyebrow: 'BRAND & DESIGN MONOGRAPH',
          title: 'Craftsmanship in Calm Software: Designing Without Noise',
          subtitle: 'How restrained typography, warm paper contrast, and deliberate spacing earn daily trust.',
          ctaText: 'Studio Monograph • Edition IV',
          transition: 'fade',
        },
        {
          archetype: 'bento_grid',
          eyebrow: 'DESIGN PILLARS',
          title: 'Three Commitments Guiding Every Interface',
          items: [
            {
              eyebrow: '01 · CLARITY',
              title: 'Typography Carries Hierarchy',
              body: 'Strong contrast between editorial serifs and crisp sans-serif metadata replaces decorative clutter.',
            },
            {
              eyebrow: '02 · RESTRAINT',
              title: 'Earn Every Pixel on Screen',
              body: 'Controls stay hidden or quiet until intent brings them forward cleanly.',
            },
            { eyebrow: '03 · WARMTH', title: 'Tactile Contrast', body: 'Ivory paper tones soften long reading sessions.' },
            { eyebrow: '04 · SPEED', title: 'Instant Feedback', body: 'Zero-lag micro transitions.' },
          ],
          transition: 'morph',
        },
        {
          archetype: 'comparison_cards',
          eyebrow: 'UX AUDIT',
          title: 'Shifting From Generic Dashboards to Editorial Workspaces',
          items: [
            {
              eyebrow: 'LEGACY PATTERNS',
              title: 'Cluttered & Fatiguing',
              bullets: [
                'Heavy box shadows and competing accent colors everywhere.',
                'Fixed placeholder text walls with zero visual rhythm.',
                'Disconnected tools forcing constant context switches.',
              ],
            },
            {
              eyebrow: 'OUR STANDARD',
              title: 'Calm & Intentional',
              bullets: [
                'Single disciplined accent hue + generous margins.',
                'Varied visual archetypes matched to the story being told.',
                'Seamless bridge between rough notes and polished artifacts.',
              ],
              badge: 'North Star',
            },
          ],
          transition: 'morph',
        },
        {
          archetype: 'quote_impact',
          eyebrow: 'DESIGN CREDO',
          title: 'Perfection is achieved not when there is nothing more to add, but when there is nothing left to take away.',
          quoteAuthor: 'Antoine de Saint-Exupery',
          transition: 'fade',
        },
        {
          archetype: 'closing_cta',
          eyebrow: 'DESIGN STUDIO',
          title: 'Build Things People Enjoy Opening Every Morning',
          subtitle: 'Thank you — open floor for critique, typography pairing feedback, and prototype review.',
          ctaText: 'Docium Design Guild',
          transition: 'fade',
        },
      ]),
  },
];

