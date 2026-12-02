'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import type { AnyWorkspaceItem, DocumentItem, PresentationItem, SpreadsheetItem } from '@/lib/types';
import { PAPER_SIZES_MM, getResolvedMargins } from '@/components/editor/utils/pageMetrics';
import { SlideThumbnailPreview } from '@/components/slides/SlideCanvasStage';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { colIndexToLetter, formatCoord, parseCoord } from '@/lib/sheets/cellUtils';
import { formatCellValue } from '@/lib/sheets/numberFormat';

declare global {
  interface Window {
    __DOCIUM_RENDER_READY__?: boolean;
    __DOCIUM_ITEM__?: AnyWorkspaceItem | null;
    __DOCIUM_EXPORT_DOCX_BASE64__?: () => Promise<string>;
  }
}

export default function McpRenderPage() {
  return (
    <Suspense fallback={<div className="p-8 font-sans text-sm text-gray-500 bg-white min-h-screen">Loading...</div>}>
      <McpRenderContent />
    </Suspense>
  );
}

function McpRenderContent() {
  const params = useParams<{ itemId: string }>();
  const searchParams = useSearchParams();
  const itemId = params?.itemId;
  const sheetIdParam = searchParams.get('sheetId');

  const [item, setItem] = useState<AnyWorkspaceItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!itemId) return;
    let active = true;
    window.__DOCIUM_RENDER_READY__ = false;

    fetch(`/api/mcp/workspace?id=${encodeURIComponent(itemId)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Item ${itemId} not found (${res.status})`);
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        const loaded = data.item as AnyWorkspaceItem;
        setItem(loaded);
        window.__DOCIUM_ITEM__ = loaded;

        if (loaded.type === 'doc') {
          window.__DOCIUM_EXPORT_DOCX_BASE64__ = async () => {
            const { generateDocxBlob } = await import('@/components/editor/utils/exportDocx');
            const doc = loaded as DocumentItem;
            const blob = await generateDocxBlob(doc.title, doc.content || '<p></p>', {
              pageSize: doc.pageSize,
              orientation: doc.orientation,
              margins: doc.margins,
              columns: doc.columns,
              headerText: doc.headerText,
              footerText: doc.footerText,
              headerAlign: doc.headerAlign,
              footerAlign: doc.footerAlign,
              firstPageHeaderText: doc.firstPageHeaderText,
              firstPageFooterText: doc.firstPageFooterText,
              showHeaderLine: doc.showHeaderLine,
              showFooterLine: doc.showFooterLine,
              showPageNumbers: doc.showPageNumbers,
              pageNumberPosition: doc.pageNumberPosition,
              differentFirstPage: doc.differentFirstPage,
              watermarkText: doc.watermarkText,
              pageColor: doc.pageColor,
              pageBorder: doc.pageBorder,
              pageBorderColor: doc.pageBorderColor,
            });
            const buf = await blob.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let binary = '';
            for (let i = 0; i < bytes.length; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            return btoa(binary);
          };
        }

        requestAnimationFrame(() => {
          setTimeout(() => {
            if (active) window.__DOCIUM_RENDER_READY__ = true;
          }, 150);
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load item');
        window.__DOCIUM_RENDER_READY__ = true;
      });

    return () => {
      active = false;
    };
  }, [itemId]);

  if (error) {
    return (
      <div className="p-8 font-sans text-sm text-red-600 bg-white min-h-screen">
        {error}
      </div>
    );
  }

  if (!item) {
    return <div className="p-8 font-sans text-sm text-gray-500 bg-white min-h-screen">Loading...</div>;
  }

  if (item.type === 'doc') {
    return <DocPrintView doc={item as DocumentItem} />;
  }
  if (item.type === 'slide') {
    return <SlidePrintView doc={item as PresentationItem} />;
  }
  if (item.type === 'sheet') {
    return <SheetPrintView doc={item as SpreadsheetItem} targetSheetId={sheetIdParam || undefined} />;
  }

  return (
    <div className="p-8 font-sans text-sm bg-white min-h-screen">
      Unsupported item type: {item.type}
    </div>
  );
}

function DocPrintView({ doc }: { doc: DocumentItem }) {
  const pageKey = doc.pageSize && doc.pageSize !== 'custom' ? doc.pageSize : 'A4';
  const sizeSpec = PAPER_SIZES_MM[pageKey] || PAPER_SIZES_MM.A4;
  const isLandscape = doc.orientation === 'landscape';
  const pageWidthMm = isLandscape ? Math.max(sizeSpec.width, sizeSpec.height) : Math.min(sizeSpec.width, sizeSpec.height);
  const pageHeightMm = isLandscape ? Math.min(sizeSpec.width, sizeSpec.height) : Math.max(sizeSpec.width, sizeSpec.height);
  const margins = getResolvedMargins(doc.margins);

  return (
    <div className="bg-white min-h-screen text-[#171c19]">
      <style>{`
        @page {
          size: ${pageWidthMm}mm ${pageHeightMm}mm;
          margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
        }
        html, body {
          background: ${doc.pageColor || '#ffffff'} !important;
          margin: 0 !important;
          padding: 0 !important;
        }
      `}</style>
      <div
        className="ProseMirror mx-auto text-[11pt] leading-[1.42] [&_h1]:text-[20pt] [&_h1]:font-bold [&_h1]:text-[#245c45] [&_h1]:mb-3 [&_h2]:text-[15pt] [&_h2]:font-semibold [&_h2]:text-[#398568] [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-[12.5pt] [&_h3]:font-semibold [&_h3]:mt-3 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-2.5 [&_blockquote]:border-l-4 [&_blockquote]:border-[#245c45] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-gray-600 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-[#cbd5e1] [&_th]:bg-[#f1f5f3] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-[#cbd5e1] [&_td]:px-2.5 [&_td]:py-1.5"
        style={{
          columnCount: doc.columns && doc.columns > 1 ? doc.columns : undefined,
          columnGap: doc.columns && doc.columns > 1 ? '10mm' : undefined,
          backgroundColor: doc.pageColor || '#ffffff',
        }}
        dangerouslySetInnerHTML={{ __html: doc.content || '<p></p>' }}
      />
    </div>
  );
}

function SlidePrintView({ doc }: { doc: PresentationItem }) {
  const aspectW = doc.aspectRatio === '4:3' ? 10 : 13.3333;
  const aspectH = doc.aspectRatio === '4:3' ? 7.5 : doc.aspectRatio === '16:10' ? 8.3333 : 7.5;

  return (
    <div className="bg-white m-0 p-0">
      <style>{`
        @page {
          size: ${aspectW}in ${aspectH}in;
          margin: 0;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .mcp-slide-page {
          width: 100vw;
          height: 100vh;
          page-break-after: always;
          break-after: page;
          overflow: hidden;
          position: relative;
        }
        .mcp-slide-page:last-child {
          page-break-after: auto;
          break-after: auto;
        }
      `}</style>
      {doc.slides.map((slide, idx) => (
        <div key={slide.id} className="mcp-slide-page">
          <SlideThumbnailPreview doc={doc} slide={slide} slideIndex={idx} />
        </div>
      ))}
    </div>
  );
}

function SheetPrintView({
  doc,
  targetSheetId,
}: {
  doc: SpreadsheetItem;
  targetSheetId?: string;
}) {
  const evaluatedMap = useMemo(
    () => evaluateWorkbook({ sheets: doc.sheets, activeSheetId: doc.activeSheetId }),
    [doc.sheets, doc.activeSheetId]
  );

  const sheetsToRender = useMemo(() => {
    if (targetSheetId) {
      const match = doc.sheets.find((s) => s.id === targetSheetId || s.name === targetSheetId);
      if (match) return [match];
    }
    return doc.sheets;
  }, [doc.sheets, targetSheetId]);

  return (
    <div className="bg-white text-[#171c19] p-4 space-y-6 font-sans">
      <style>{`
        @page {
          size: landscape;
          margin: 10mm;
        }
        html, body {
          margin: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .mcp-sheet-section {
          page-break-after: always;
          break-after: page;
        }
        .mcp-sheet-section:last-child {
          page-break-after: auto;
          break-after: auto;
        }
      `}</style>
      {sheetsToRender.map((sheet) => {
        let maxRow = 1;
        let maxCol = 0;
        for (const key of Object.keys(sheet.cells)) {
          const parsed = parseCoord(key);
          if (parsed) {
            if (parsed.row > maxRow) maxRow = parsed.row;
            if (parsed.col > maxCol) maxCol = parsed.col;
          }
        }
        const cols = Math.max(1, maxCol + 1);

        return (
          <div key={sheet.id} className="mcp-sheet-section">
            <h2 className="text-sm font-bold text-[#245c45] mb-2">
              {doc.title} — {sheet.name}
            </h2>
            <table className="w-full border-collapse text-[10pt]">
              <thead>
                <tr>
                  <th className="border border-gray-300 bg-gray-100 px-2 py-1 text-center text-[9pt] text-gray-500 w-8" />
                  {Array.from({ length: cols }, (_, c) => (
                    <th key={c} className="border border-gray-300 bg-gray-100 px-2 py-1 text-center text-[9pt] text-gray-600">
                      {colIndexToLetter(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: maxRow }, (_, rIdx) => {
                  const rowNum = rIdx + 1;
                  return (
                    <tr key={rowNum}>
                      <td className="border border-gray-300 bg-gray-50 px-2 py-1 text-center text-[9pt] text-gray-500 font-mono">
                        {rowNum}
                      </td>
                      {Array.from({ length: cols }, (_, cIdx) => {
                        const coord = formatCoord(cIdx, rowNum);
                        const cell = sheet.cells[coord];
                        const evaluated = evaluatedMap.get(`${sheet.id}::${coord}`) ?? cell?.value ?? '';
                        const display = cell ? formatCellValue(evaluated, cell) : '';
                        return (
                          <td
                            key={cIdx}
                            style={{
                              backgroundColor: cell?.bg || undefined,
                              color: cell?.color || undefined,
                              fontWeight: cell?.bold ? 700 : undefined,
                              fontStyle: cell?.italic ? 'italic' : undefined,
                              textDecoration:
                                [cell?.underline ? 'underline' : '', cell?.strikethrough ? 'line-through' : '']
                                  .filter(Boolean)
                                  .join(' ') || undefined,
                              textAlign: cell?.align || 'left',
                              fontSize: cell?.fontSize ? `${cell.fontSize}pt` : undefined,
                            }}
                            className="border border-gray-300 px-2 py-1 align-middle"
                          >
                            {display}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
