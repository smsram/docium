import { PresentationItem, SlideElement, SlideLayoutType, SlidePage, SlideThemeId } from '@/lib/types';
import { formatSlideNumberLabel, getThemeDefinition, shouldShowSlideNumber, SLIDE_THEMES } from './slideCatalog';
import { resolveFontFamilyValue } from '@/lib/editor/fontCatalog';
import { formatMathExpression } from '@/lib/editor/mathUtils';

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function toHex6(color?: string, fallback = '171C19'): string {
  if (!color) return fallback;
  const clean = color.replace('#', '').trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return clean;
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
  }
  return fallback;
}

function getSlideDimsEmu(aspectRatio?: PresentationItem['aspectRatio']): { cx: number; cy: number; type: string } {
  if (aspectRatio === '4:3') return { cx: 9144000, cy: 6858000, type: 'screen4x3' };
  if (aspectRatio === '16:10') return { cx: 10972800, cy: 6858000, type: 'screen16x10' };
  return { cx: 12192000, cy: 6858000, type: 'screen16x9' };
}

function getSlidePageSizeMm(aspectRatio?: PresentationItem['aspectRatio']): { wMm: number; hMm: number } {
  if (aspectRatio === '4:3') return { wMm: 254, hMm: 190.5 };
  if (aspectRatio === '16:10') return { wMm: 279.4, hMm: 174.6 };
  return { wMm: 297, hMm: 167 }; // crisp 16:9 widescreen printable sheet
}

function mapShapeToOoxmlPreset(kind?: SlideElement['shapeKind']): string {
  switch (kind) {
    case 'rounded_rect': return 'roundRect';
    case 'terminator': return 'flowChartTerminator';
    case 'ellipse': return 'ellipse';
    case 'triangle': return 'triangle';
    case 'right_triangle': return 'rtTriangle';
    case 'diamond': return 'diamond';
    case 'decision': return 'flowChartDecision';
    case 'pentagon': return 'pentagon';
    case 'hexagon': return 'hexagon';
    case 'octagon': return 'octagon';
    case 'cross': return 'plus';
    case 'heart': return 'heart';
    case 'cloud': return 'cloud';
    case 'star': return 'star5';
    case 'star_4': return 'star4';
    case 'banner': return 'ribbon';
    case 'arrow_right': return 'rightArrow';
    case 'arrow_left': return 'leftArrow';
    case 'arrow_up': return 'upArrow';
    case 'arrow_down': return 'downArrow';
    case 'callout': return 'wedgeRoundRectCallout';
    case 'oval_callout': return 'wedgeEllipseCallout';
    case 'process': return 'flowChartProcess';
    case 'document': return 'flowChartDocument';
    case 'data': return 'flowChartInputOutput';
    case 'database': return 'flowChartMagneticDisk';
    case 'badge': return 'round2SameRect';
    case 'line':
    case 'line_arrow':
    case 'line_left_arrow':
    case 'line_double_arrow':
      return 'line';
    case 'connector':
      return 'bentConnector3';
    default:
      return 'rect';
  }
}

function mapTransitionTag(slide: SlidePage): string {
  const tr = slide.transition;
  if (!tr || tr.type === 'none') return '';
  const spd = tr.durationMs <= 300 ? 'fast' : tr.durationMs <= 600 ? 'med' : 'slow';
  switch (tr.type) {
    case 'cut': return `<p:transition spd="${spd}"><p:cut/></p:transition>`;
    case 'fade':
    case 'morph':
    case 'flash':
      return `<p:transition spd="${spd}"><p:fade/></p:transition>`;
    case 'push': return `<p:transition spd="${spd}"><p:push dir="r"/></p:transition>`;
    case 'wipe': return `<p:transition spd="${spd}"><p:wipe dir="r"/></p:transition>`;
    case 'split': return `<p:transition spd="${spd}"><p:split/></p:transition>`;
    case 'reveal':
    case 'uncover':
      return `<p:transition spd="${spd}"><p:pull dir="l"/></p:transition>`;
    case 'cover': return `<p:transition spd="${spd}"><p:cover dir="r"/></p:transition>`;
    case 'random_bars': return `<p:transition spd="${spd}"><p:randomBar/></p:transition>`;
    case 'shape': return `<p:transition spd="${spd}"><p:circle/></p:transition>`;
    case 'zoom': return `<p:transition spd="${spd}"><p:zoom/></p:transition>`;
    case 'dissolve': return `<p:transition spd="${spd}"><p:dissolve/></p:transition>`;
    case 'blinds': return `<p:transition spd="${spd}"><p:blinds/></p:transition>`;
    case 'clock':
    case 'flip':
    case 'cube':
      return `<p:transition spd="${spd}"><p:wheel/></p:transition>`;
    default:
      return '';
  }
}

/**
 * Pure-JS PowerPoint (.pptx) Exporter via JSZip.
 * Exports slides, positioned shapes, formatted typography, tables, charts (summary table/box),
 * embedded images, slide backgrounds, speaker notes, and OOXML slide transitions.
 */
export async function exportPresentationToPptx(doc: PresentationItem): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const dims = getSlideDimsEmu(doc.aspectRatio);
  const mediaFiles: { path: string; base64: string; ext: string }[] = [];
  const slideRels: string[][] = [];
  const slideMediaCounter = { count: 0 };

  doc.slides.forEach((slide, sIdx) => {
    const theme = getThemeDefinition(slide.theme || doc.theme);
    const bgHex = toHex6(slide.bgColor || theme.bgColor, 'FFFFFF');
    const relsForSlide: string[] = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`,
    ];
    let nextRelId = 2;

    if (slide.notes && slide.notes.trim()) {
      const nId = `rId${nextRelId++}`;
      relsForSlide.push(
        `<Relationship Id="${nId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${sIdx + 1}.xml"/>`
      );
      const notesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeXml(slide.notes)}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;
      zip.file(`ppt/notesSlides/notesSlide${sIdx + 1}.xml`, notesXml);
      zip.file(
        `ppt/notesSlides/_rels/notesSlide${sIdx + 1}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${sIdx + 1}.xml"/></Relationships>`
      );
    }

    const shapesXml: string[] = [];
    slide.elements.forEach((el, elIdx) => {
      if (el.hidden) return;
      const x = Math.round((Math.max(0, el.x) / 100) * dims.cx);
      const y = Math.round((Math.max(0, el.y) / 100) * dims.cy);
      const cx = Math.max(91440, Math.round((Math.max(2, el.width) / 100) * dims.cx));
      const cy = Math.max(91440, Math.round((Math.max(2, el.height) / 100) * dims.cy));
      const spId = elIdx + 2;
      const rotAttr = el.rotation ? ` rot="${Math.round(el.rotation * 60000)}"` : '';

      // Images (data URI)
      if (el.type === 'image' && el.content?.startsWith('data:image/')) {
        const mimeMatch = el.content.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
        if (mimeMatch) {
          const ext = mimeMatch[1] === 'jpeg' ? 'jpg' : mimeMatch[1].replace('+xml', '');
          slideMediaCounter.count++;
          const mFile = `media/image${slideMediaCounter.count}.${ext}`;
          mediaFiles.push({ path: `ppt/${mFile}`, base64: mimeMatch[2], ext });
          const rId = `rId${nextRelId++}`;
          relsForSlide.push(
            `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../${mFile}"/>`
          );
          shapesXml.push(`<p:pic>
            <p:nvPicPr><p:cNvPr id="${spId}" name="Picture ${spId}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
            <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
            <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
          </p:pic>`);
          return;
        }
      }

      // Native PowerPoint Table
      if (el.type === 'table' && el.tableData?.rows?.length) {
        const rows = el.tableData.rows;
        const colsCount = Math.max(1, rows[0]?.length || 1);
        const colW = Math.round(cx / colsCount);
        const rowH = Math.round(cy / Math.max(1, rows.length));
        const gridCols = Array.from({ length: colsCount }, () => `<a:gridCol w="${colW}"/>`).join('');
        const trs = rows
          .map((row, rIdx) => {
            const isHdr = el.tableData?.headerRow !== false && rIdx === 0;
            const tds = row
              .map((cellTxt) => {
                const fillHex = isHdr ? toHex6(el.tableData?.accentColor || theme.accentColor, '245C45') : rIdx % 2 === 1 ? 'F8FAF8' : 'FFFFFF';
                const txtHex = isHdr ? 'FFFFFF' : '171C19';
                return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1200"${isHdr ? ' b="1"' : ''}><a:solidFill><a:srgbClr val="${txtHex}"/></a:solidFill></a:rPr><a:t>${escapeXml(cellTxt || '')}</a:t></a:r></a:p></a:txBody><a:tcPr><a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill></a:tcPr></a:tc>`;
              })
              .join('');
            return `<a:tr h="${rowH}">${tds}</a:tr>`;
          })
          .join('');
        shapesXml.push(`<p:graphicFrame>
          <p:nvGraphicFramePr><p:cNvPr id="${spId}" name="Table ${spId}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
          <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
          <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${trs}</a:tbl></a:graphicData></a:graphic>
        </p:graphicFrame>`);
        return;
      }

      // Text boxes, Titles, Subtitles, Shapes, Charts (summary card)
      const isShape = el.type === 'shape';
      const prst = isShape ? mapShapeToOoxmlPreset(el.shapeKind) : 'rect';
      const fillXml = el.bgColor
        ? `<a:solidFill><a:srgbClr val="${toHex6(el.bgColor)}"/></a:solidFill>`
        : '<a:noFill/>';
      const lineXml = el.borderColor && (el.borderWidth ?? 0) > 0
        ? `<a:ln w="${Math.round((el.borderWidth || 1) * 12700)}"><a:solidFill><a:srgbClr val="${toHex6(el.borderColor)}"/></a:solidFill></a:ln>`
        : '<a:ln><a:noFill/></a:ln>';

      const fontName = (resolveFontFamilyValue(el.fontFamily).split(',')[0] || 'Calibri').replace(/['"]/g, '').trim();
      const fontSz = Math.round((el.fontSize || 16) * 100);
      const txtHex = toHex6(el.color || (el.type === 'title' ? theme.titleColor : theme.bodyColor));
      const algn = el.textAlign === 'center' ? 'ctr' : el.textAlign === 'right' ? 'r' : el.textAlign === 'justify' ? 'just' : 'l';
      const vAnch = el.verticalAlign === 'middle' ? 'ctr' : el.verticalAlign === 'bottom' ? 'b' : 't';

      const bodyText =
        el.type === 'chart' && el.chartData
          ? `${el.chartData.title || 'Chart'}\n` +
            el.chartData.categories
              .map((cat, idx) => `${cat}: ${el.chartData!.series.map((s) => `${s.name}=${s.values[idx] ?? 0}`).join(', ')}`)
              .join('\n')
          : el.type === 'equation'
          ? formatMathExpression(el.content || '')
          : el.content || '';

      const paras = bodyText
        .split(/\r?\n/)
        .map(
          (line) =>
            `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="${fontSz}"${el.bold ? ' b="1"' : ''}${el.italic ? ' i="1"' : ''}${el.underline ? ' u="sng"' : ''}${el.strikethrough ? ' strike="sngStrike"' : ''}><a:solidFill><a:srgbClr val="${txtHex}"/></a:solidFill><a:latin typeface="${escapeXml(fontName)}"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
        )
        .join('');

      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${spId}" name="Object ${spId}"/><p:cNvSpPr${isShape ? '' : ' txBox="1"'}/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${fillXml}${lineXml}</p:spPr>
        <p:txBody><a:bodyPr anchor="${vAnch}" wrap="square"/><a:lstStyle/>${paras}</p:txBody>
      </p:sp>`);
    });

    // Optional slide background image data URI
    let bgXml = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    if (slide.bgImage?.startsWith('data:image/')) {
      const m = slide.bgImage.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
      if (m) {
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1].replace('+xml', '');
        slideMediaCounter.count++;
        const mFile = `media/image${slideMediaCounter.count}.${ext}`;
        mediaFiles.push({ path: `ppt/${mFile}`, base64: m[2], ext });
        const bgRelId = `rId${nextRelId++}`;
        relsForSlide.push(
          `<Relationship Id="${bgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../${mFile}"/>`
        );
        bgXml = `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${bgRelId}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`;
      }
    }

    // Optional slide number / footer textbox when explicitly enabled
    if (shouldShowSlideNumber(doc, slide, sIdx)) {
      const numLabel = formatSlideNumberLabel(doc, sIdx);
      const pos = doc.slideNumberConfig?.position || 'bottom-right';
      const numX = pos.includes('left') ? Math.round(0.03 * dims.cx) : pos.includes('center') ? Math.round(0.42 * dims.cx) : Math.round(0.84 * dims.cx);
      const numY = pos.startsWith('top') ? Math.round(0.03 * dims.cy) : Math.round(0.92 * dims.cy);
      const numClr = toHex6(doc.slideNumberConfig?.color || theme.mutedColor);
      const numSz = Math.round((doc.slideNumberConfig?.fontSize || 11) * 100);
      shapesXml.push(`<p:sp>
        <p:nvSpPr><p:cNvPr id="${slide.elements.length + 20}" name="Slide Number"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="${numX}" y="${numY}"/><a:ext cx="${Math.round(0.13 * dims.cx)}" cy="${Math.round(0.05 * dims.cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${pos.includes('left') ? 'l' : pos.includes('center') ? 'ctr' : 'r'}"/><a:r><a:rPr lang="en-US" sz="${numSz}"><a:solidFill><a:srgbClr val="${numClr}"/></a:solidFill></a:rPr><a:t>${escapeXml(numLabel)}</a:t></a:r></a:p></p:txBody>
      </p:sp>`);
    }

    slideRels.push(relsForSlide);
    const transXml = mapTransitionTag(slide);

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"${slide.hidden ? ' show="0"' : ''}>
  <p:cSld>
    ${bgXml}
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapesXml.join('\n')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
  ${transXml}
</p:sld>`;

    zip.file(`ppt/slides/slide${sIdx + 1}.xml`, slideXml);
    zip.file(
      `ppt/slides/_rels/slide${sIdx + 1}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsForSlide.join('')}</Relationships>`
    );
  });

  // Media assets
  for (const mf of mediaFiles) {
    zip.file(mf.path, mf.base64, { base64: true });
  }

  // Master, Layout, Theme
  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Docium Theme">
  <a:themeElements>
    <a:clrScheme name="Docium">
      <a:dk1><a:srgbClr val="171C19"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="245C45"/></a:dk2><a:lt2><a:srgbClr val="EAF2ED"/></a:lt2>
      <a:accent1><a:srgbClr val="245C45"/></a:accent1><a:accent2><a:srgbClr val="398568"/></a:accent2>
      <a:accent3><a:srgbClr val="2563EB"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="0D9488"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`
  );
  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );
  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`
  );

  // presentation.xml & rels
  const sldIdsXml = doc.slides
    .map((_, idx) => `<p:sldId id="${256 + idx}" r:id="rId${idx + 2}"/>`)
    .join('');
  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdsXml}</p:sldIdLst>
  <p:sldSz cx="${dims.cx}" cy="${dims.cy}" type="${dims.type}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presRels = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...doc.slides.map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx + 1}.xml"/>`
    ),
  ];
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`
  );

  const mediaExts = Array.from(new Set(mediaFiles.map((m) => m.ext)));
  const mediaDefaults = mediaExts
    .map((ext) => `<Default Extension="${ext}" ContentType="image/${ext === 'jpg' ? 'jpeg' : ext}"/>`)
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${mediaDefaults}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${doc.slides
    .map(
      (sl, idx) =>
        `<Override PartName="/ppt/slides/slide${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>` +
        (sl.notes?.trim()
          ? `<Override PartName="/ppt/notesSlides/notesSlide${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`
          : '')
    )
    .join('')}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

/**
 * Pure-JS PowerPoint (.pptx) Importer via JSZip.
 */
export async function importPptxFile(file: File): Promise<{ slides: SlidePage[]; title?: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext !== 'pptx' && ext !== 'ppsx') {
    throw new Error(`Unsupported presentation format ".${ext}". Please select a .pptx file.`);
  }

  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  const presXml = (await zip.file('ppt/presentation.xml')?.async('string')) || '';
  const cxMatch = presXml.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  const presCx = cxMatch ? Number(cxMatch[1]) : 12192000;
  const presCy = cxMatch ? Number(cxMatch[2]) : 6858000;

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('No readable slides found in this PPTX package.');
  }

  const importedSlides: SlidePage[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const sXml = (await zip.file(slidePaths[i])?.async('string')) || '';
    const bgHex = sXml.match(/<p:bg>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/)?.[1];
    const elements: SlideElement[] = [];

    const spMatches = sXml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) || [];
    spMatches.forEach((sp, spIdx) => {
      const texts = Array.from(sp.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)).map((pm) => {
        const ts = Array.from(pm[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)).map((m) => unescapeXml(m[1]));
        return ts.join('');
      });
      const content = texts.filter((t) => t !== undefined).join('\n').trim();
      const offM = sp.match(/<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"/);
      const extM = sp.match(/<a:ext\s+cx="(\d+)"\s+cy="(\d+)"/);
      const szM = sp.match(/\bsz="(\d+)"/);
      const clrM = sp.match(/<a:rPr[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);
      const fillM = sp.match(/<p:spPr>[\s\S]*?<a:solidFill>\s*<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);

      const xPct = offM ? Math.max(0, Math.min(92, Math.round((Number(offM[1]) / presCx) * 100))) : 8;
      const yPct = offM ? Math.max(0, Math.min(90, Math.round((Number(offM[2]) / presCy) * 100))) : spIdx === 0 ? 10 : 28;
      const wPct = extM ? Math.max(10, Math.min(95, Math.round((Number(extM[1]) / presCx) * 100))) : 84;
      const hPct = extM ? Math.max(6, Math.min(85, Math.round((Number(extM[2]) / presCy) * 100))) : spIdx === 0 ? 16 : 45;
      const fontPt = szM ? Math.max(10, Math.min(72, Math.round(Number(szM[1]) / 100))) : spIdx === 0 ? 32 : 16;
      const isTitlePlaceholder = /type="(?:title|ctrTitle)"/i.test(sp) || (spIdx === 0 && fontPt >= 24);

      if (!content && !fillM) return;

      elements.push({
        id: `el-imp-${Date.now()}-${i}-${spIdx}`,
        type: isTitlePlaceholder ? 'title' : !content && fillM ? 'shape' : 'text',
        content,
        x: xPct,
        y: yPct,
        width: wPct,
        height: hPct,
        fontSize: fontPt,
        bold: isTitlePlaceholder || /\bb="1"/.test(sp),
        color: clrM ? `#${clrM[1]}` : '#171C19',
        bgColor: fillM ? `#${fillM[1]}` : undefined,
      });
    });

    const slideTitle =
      elements.find((e) => e.type === 'title')?.content.split('\n')[0]?.slice(0, 48) || `Slide ${i + 1}`;
    const notesPath = slidePaths[i].replace('ppt/slides/slide', 'ppt/notesSlides/notesSlide');
    const notesXml = (await zip.file(notesPath)?.async('string')) || '';
    const notesText = Array.from(notesXml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g))
      .map((m) => unescapeXml(m[1]))
      .join(' ')
      .trim();

    importedSlides.push({
      id: `slide-imp-${Date.now()}-${i}`,
      title: slideTitle,
      notes: notesText || undefined,
      bgColor: bgHex ? `#${bgHex}` : '#FFFFFF',
      elements,
      transition: { type: 'fade', durationMs: 450, advanceOnClick: true },
    });
  }

  return { slides: importedSlides, title: baseTitle };
}

export function exportPresentationToHtml(doc: PresentationItem): string {
  const slideCards = doc.slides.map((slide, idx) => {
    const t = getThemeDefinition(slide.theme || doc.theme);
    const bg = slide.bgGradient || slide.bgColor || t.bgGradient || t.bgColor;
    const els = slide.elements
      .filter((e) => !e.hidden)
      .map((el) => {
        const style = [
          'position:absolute',
          `left:${el.x}%`,
          `top:${el.y}%`,
          `width:${el.width}%`,
          `height:${el.height}%`,
          `font-family:${resolveFontFamilyValue(el.fontFamily)}`,
          `font-size:${el.fontSize || 16}px`,
          `color:${el.color || t.bodyColor}`,
          el.bgColor ? `background:${el.bgColor}` : '',
          el.bold ? 'font-weight:700' : '',
          el.italic ? 'font-style:italic' : '',
          el.underline ? 'text-decoration:underline' : '',
          el.textAlign ? `text-align:${el.textAlign}` : '',
          el.borderRadius ? `border-radius:${el.borderRadius}px` : '',
          el.borderColor && el.borderWidth ? `border:${el.borderWidth}px solid ${el.borderColor}` : '',
          'padding:8px;box-sizing:border-box;overflow:hidden',
        ]
          .filter(Boolean)
          .join(';');
        const body =
          el.type === 'image' && el.content
            ? `<img src="${escapeXml(el.content)}" style="width:100%;height:100%;object-fit:${el.imageFit || 'contain'}"/>`
            : el.type === 'table' && el.tableData
            ? `<table style="width:100%;height:100%;border-collapse:collapse;font-size:12px">${el.tableData.rows
                .map(
                  (r, ri) =>
                    `<tr>${r
                      .map(
                        (c) =>
                          `<td style="border:1px solid #cbd5e1;padding:4px 8px;${ri === 0 && el.tableData?.headerRow !== false ? `background:${el.tableData?.accentColor || t.accentColor};color:#fff;font-weight:700` : ''}">${escapeXml(c)}</td>`
                      )
                      .join('')}</tr>`
                )
                .join('')}</table>`
            : `<div style="white-space:pre-wrap;line-height:1.4">${escapeXml(el.content)}</div>`;
        return `<div style="${style}">${body}</div>`;
      })
      .join('');
    const bgImgHtml = slide.bgImage
      ? `<img src="${escapeXml(slide.bgImage)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${slide.bgImageFit || 'cover'};opacity:${slide.bgImageOpacity ?? 1};pointer-events:none"/>`
      : '';
    const numHtml = shouldShowSlideNumber(doc, slide, idx)
      ? `<div style="position:absolute;right:14px;bottom:10px;font-size:${doc.slideNumberConfig?.fontSize || 11}px;color:${doc.slideNumberConfig?.color || t.mutedColor};font-family:monospace">${escapeXml(formatSlideNumberLabel(doc, idx))}</div>`
      : '';
    const ftrHtml = slide.footerText
      ? `<div style="position:absolute;left:14px;bottom:10px;font-size:10px;color:${t.mutedColor}">${escapeXml(slide.footerText)}</div>`
      : '';
    return `<section style="position:relative;width:960px;height:540px;margin:24px auto;background:${bg};border:1px solid #d1d5db;border-radius:10px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.08)">${bgImgHtml}${els}${ftrHtml}${numHtml}</section>`;
  });

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeXml(doc.title)}</title></head><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Calibri,sans-serif">${slideCards.join('')}</body></html>`;
}

/**
 * Prints or saves the entire deck as crisp aspect-matched pages (1 slide per page, zero UI chrome).
 */
export function printPresentation(doc: PresentationItem, includeNotes = false): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const { wMm, hMm } = getSlidePageSizeMm(doc.aspectRatio);

  const styleId = 'docium-slide-print-page-styles';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    @media print {
      @page {
        size: ${wMm}mm ${includeNotes ? hMm + 50 : hMm}mm;
        margin: 0 !important;
      }
    }
  `;

  const oldRoot = document.getElementById('docium-slide-print-root');
  if (oldRoot) oldRoot.remove();

  const pagesHtml = doc.slides
    .filter((s) => !s.hidden)
    .map((slide, idx) => {
      const t = getThemeDefinition(slide.theme || doc.theme);
      const bg = slide.bgGradient || slide.bgColor || t.bgGradient || t.bgColor;
      const elsHtml = slide.elements
        .filter((e) => !e.hidden)
        .map((el) => {
          const style = [
            'position:absolute',
            `left:${el.x}%`,
            `top:${el.y}%`,
            `width:${el.width}%`,
            `height:${el.height}%`,
            `font-family:${resolveFontFamilyValue(el.fontFamily)}`,
            `font-size:${el.fontSize || 16}px`,
            `color:${el.color || t.bodyColor}`,
            el.bgColor ? `background:${el.bgColor}` : '',
            el.bold ? 'font-weight:700' : '',
            el.italic ? 'font-style:italic' : '',
            el.underline ? 'text-decoration:underline' : '',
            el.textAlign ? `text-align:${el.textAlign}` : '',
            el.borderRadius ? `border-radius:${el.borderRadius}px` : '',
            el.borderColor && el.borderWidth ? `border:${el.borderWidth}px solid ${el.borderColor}` : '',
            'padding:8px;box-sizing:border-box;overflow:hidden',
          ]
            .filter(Boolean)
            .join(';');
          const inner =
            el.type === 'image' && el.content
              ? `<img src="${escapeXml(el.content)}" style="width:100%;height:100%;object-fit:${el.imageFit || 'contain'}"/>`
              : `<div style="white-space:pre-wrap;line-height:1.4">${escapeXml(el.content)}</div>`;
          return `<div style="${style}">${inner}</div>`;
        })
        .join('');

      const notesBlock =
        includeNotes && slide.notes
          ? `<div style="padding:10px 24px;border-top:1px solid #e5e7eb;background:#fafafa;font-size:11pt;color:#374151;height:44mm;overflow:hidden"><strong>Speaker Notes:</strong> ${escapeXml(slide.notes)}</div>`
          : '';

      const bgImgPrint = slide.bgImage
        ? `<img src="${escapeXml(slide.bgImage)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${slide.bgImageFit || 'cover'};opacity:${slide.bgImageOpacity ?? 1};pointer-events:none"/>`
        : '';
      const numPrint = shouldShowSlideNumber(doc, slide, idx)
        ? `<div style="position:absolute;right:16px;bottom:10px;font-size:${doc.slideNumberConfig?.fontSize || 9}pt;color:${doc.slideNumberConfig?.color || t.mutedColor};font-family:monospace">${escapeXml(formatSlideNumberLabel(doc, idx))}</div>`
        : '';
      const ftrPrint = slide.footerText
        ? `<div style="position:absolute;left:16px;bottom:10px;font-size:9pt;color:${t.mutedColor}">${escapeXml(slide.footerText)}</div>`
        : '';

      return `<div class="docium-slide-print-page" style="width:${wMm}mm;height:${includeNotes ? hMm + 50 : hMm}mm;position:relative;overflow:hidden;background:#ffffff;page-break-after:always;break-after:page">
        <div style="position:relative;width:${wMm}mm;height:${hMm}mm;background:${bg};overflow:hidden">
          ${bgImgPrint}
          ${elsHtml}
          ${ftrPrint}
          ${numPrint}
        </div>
        ${notesBlock}
      </div>`;
    })
    .join('');

  const root = document.createElement('div');
  root.id = 'docium-slide-print-root';
  root.innerHTML = pagesHtml;
  document.body.appendChild(root);
  document.body.classList.add('docium-slide-printing');

  const cleanup = () => {
    document.body.classList.remove('docium-slide-printing');
    document.getElementById('docium-slide-print-root')?.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => window.print(), 80);
}

