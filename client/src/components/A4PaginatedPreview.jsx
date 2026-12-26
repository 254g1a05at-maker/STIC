import React from 'react';
import { FileText } from 'lucide-react';
import {
  A4_PT,
  PX_PER_PT,
  paginateEventReport
} from '../../../shared/eventReportPaginator.mjs';
import OutcomeMappingTable from './OutcomeMappingTable';

export function SritMastheadHeader({ templateMeta = null } = {}) {
  const line1 = templateMeta?.collegeNameLine1 || 'Srinivasa Ramanujan';
  const line2 = templateMeta?.collegeNameLine2 || 'Institute of Technology';
  const accreditation = templateMeta?.accreditationLine || 'AUTONOMOUS  |  NBA  |  NAAC "A" GRADE';
  const clubCode = templateMeta?.clubCode || 'CSE-STIC';
  const clubFull = templateMeta?.clubFull || 'Sustainable Technology & Innovation Club';

  return (
    <div className="a4-master-header">
      <div className="a4-srit-masthead">
        <img src="/srit_logo_exact_light.png" alt="SRIT Crest Logo" className="a4-srit-crest-logo" />
        <div className="a4-srit-title-stack">
          <div className="a4-srit-college-name">{line1}</div>
          <div className="a4-srit-college-subname">{line2}</div>
          <div className="a4-srit-sub-auto">{accreditation}</div>
        </div>
      </div>
      <div className="a4-club-subline">
        <span className="a4-club-code">{clubCode}</span>
        <span className="a4-club-pipe">|</span>
        <span className="a4-club-full">{clubFull}</span>
      </div>
      <div className="a4-header-rule" />
    </div>
  );
}

/**
 * Renders the exact output of shared/eventReportPaginator.mjs into faithful A4 sheets,
 * ensuring Real-Time Live Preview and Exported PDF match 1:1 with dynamic pagination.
 */
export default function A4PaginatedPreview({
  reportData,
  outcomeMapping,
  paginatedResult,
  zoom = 1.0
}) {
  const layout = paginatedResult || paginateEventReport(reportData, outcomeMapping);
  const ptToPx = (pt) => pt * PX_PER_PT;
  const bodyTopPx = ptToPx(A4_PT.height - A4_PT.contentTopY);

  const renderRichRuns = (tokens, lineKey) =>
    tokens.map((tok, ti) => {
      const style = {
        fontSize: `${ptToPx(tok.sizePt || 11.5).toFixed(2)}px`,
        fontWeight: tok.bold ? 700 : 400,
        fontStyle: tok.italic ? 'italic' : 'normal',
        textDecoration: tok.underline ? 'underline' : 'none',
        whiteSpace: 'pre-wrap'
      };
      return (
        <span key={`${lineKey}-t-${ti}`} style={style}>
          {tok.text}
        </span>
      );
    });

  return (
    <div
      className="a4-pages-stack"
      style={zoom !== 1 ? { zoom } : undefined}
      data-testid="a4-paginated-preview-stack"
    >
      {layout.pages.map((pg) => {
        const signatureItem = pg.items.find((it) => it.type === 'signatures');
        const flowItems = pg.items.filter((it) => it.type !== 'signatures');

        return (
          <section
            key={`live-a4-pg-${pg.pageNumber}`}
            className="a4-sheet is-preview is-exact-paginated"
            data-testid={`preview-a4-page-${pg.pageNumber}`}
            data-section-key={pg.sectionKey}
          >
            <SritMastheadHeader templateMeta={reportData?.templateMeta} />

            <div
              className="a4-paginated-body"
              style={{
                paddingTop: `${Math.max(4, bodyTopPx - 140)}px`,
                flex: 1,
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              {flowItems.map((item, idx) => {
                if (item.type === 'section-heading') {
                  return (
                    <h2 key={`it-${idx}`} className="a4-page-heading" style={{ marginBottom: '16px' }}>
                      {item.text}
                    </h2>
                  );
                }

                if (item.type === 'meta-row') {
                  return (
                    <div
                      key={`it-${idx}`}
                      className={`a4-meta-row ${item.indent ? 'is-title-row' : ''}`}
                      style={{ marginBottom: '8px', alignItems: 'start' }}
                    >
                      <span className={`a4-meta-label ${item.boldLabel ? 'is-bold' : ''}`}>
                        {item.label}
                      </span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static" style={{ whiteSpace: 'pre-wrap' }}>
                        {item.valueLines.join('\n') || '\u00A0'}
                      </div>
                    </div>
                  );
                }

                if (item.type === 'brief-heading') {
                  return (
                    <div key={`it-${idx}`} className="a4-brief-heading-row" style={{ marginTop: '10px', marginBottom: '10px' }}>
                      <div className="a4-brief-heading">{item.text}</div>
                      <div className="a4-brief-rule" />
                    </div>
                  );
                }

                if (item.type === 'rich-lines') {
                  const textAlign = item.align === 'justify' ? 'left' : (item.align || 'left');
                  return (
                    <div
                      key={`it-${idx}`}
                      className={`a4-paginated-text-block ${item.blockType === 'heading' ? 'is-heading' : ''}`}
                      style={{
                        paddingLeft: item.indent ? `${ptToPx(item.indent)}px` : '0px',
                        position: 'relative',
                        textAlign,
                        lineHeight: `${ptToPx(item.lineH).toFixed(2)}px`,
                        marginBottom: '6px'
                      }}
                    >
                      {item.listBullet && (
                        <span
                          style={{
                            position: 'absolute',
                            left: '4px',
                            fontWeight: 700
                          }}
                        >
                          {item.listBullet}
                        </span>
                      )}
                      {item.lines.map((lineTokens, li) => (
                        <div key={`ln-${idx}-${li}`}>{renderRichRuns(lineTokens, `${idx}-${li}`)}</div>
                      ))}
                    </div>
                  );
                }

                if (item.type === 'inline-image') {
                  const justify =
                    item.align === 'left' ? 'flex-start' : item.align === 'right' ? 'flex-end' : 'center';
                  return (
                    <div
                      key={`it-${idx}`}
                      style={{
                        display: 'flex',
                        justifyContent: justify,
                        margin: '4px 0 14px'
                      }}
                    >
                      <img
                        src={item.src}
                        alt="Report Media"
                        style={{
                          width: `${ptToPx(item.width)}px`,
                          height: `${ptToPx(item.height)}px`,
                          objectFit: 'contain',
                          display: 'block'
                        }}
                      />
                    </div>
                  );
                }

                if (item.type === 'table-chunk') {
                  return (
                    <div key={`it-${idx}`} style={{ margin: '4px 0 14px' }}>
                      {item.isContinuation && (
                        <div style={{ fontSize: '10.5px', color: '#64748b', fontStyle: 'italic', marginBottom: '3px' }}>
                          Table continued (headers repeated)
                        </div>
                      )}
                      <table className="a4-paginated-table">
                        {item.headerRows?.length > 0 && (
                          <thead>
                            {item.headerRows.map((hr, hri) => (
                              <tr key={`hr-${hri}`}>
                                {hr.cells.map((cell, ci) => (
                                  <th key={`hc-${ci}`}>{cell.lines.join(' ')}</th>
                                ))}
                              </tr>
                            ))}
                          </thead>
                        )}
                        <tbody>
                          {item.rows.map((br, ri) => (
                            <tr key={`br-${ri}`}>
                              {br.cells.map((cell, ci) => (
                                <td key={`bc-${ci}`}>{cell.lines.join('\n')}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }

                if (item.type === 'outcome-mapping') {
                  return (
                    <div key={`it-${idx}`} className="a4-outcome-table-embed" style={{ marginTop: '8px' }}>
                      <OutcomeMappingTable value={item.outcomeMapping} readOnly title="Outcome Mapping" />
                    </div>
                  );
                }

                if (item.type === 'event-picture') {
                  return (
                    <div
                      key={`it-${idx}`}
                      className="a4-preview-figure-block"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        marginBottom: '18px'
                      }}
                    >
                      <img
                        src={item.src}
                        alt={item.figNumber}
                        style={{
                          width: `${ptToPx(item.imgWidth)}px`,
                          height: `${ptToPx(item.imgHeight)}px`,
                          objectFit: 'contain',
                          display: 'block'
                        }}
                      />
                      <div className="a4-figure-num-clean">{item.figNumber}</div>
                      {item.caption && <div className="a4-figure-caption-clean">{item.caption}</div>}
                    </div>
                  );
                }

                if (item.type === 'pdf-page') {
                  return (
                    <div
                      key={`it-${idx}`}
                      className="a4-pdf-page-embed-preview"
                      style={{
                        width: `${ptToPx(item.width)}px`,
                        height: `${Math.min(760, ptToPx(item.height))}px`,
                        margin: '0 auto 8px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        background: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                      }}
                    >
                      <div className="a4-pdf-page-embed-bar">
                        <FileText size={13} color="#ea580c" />
                        <span>
                          {item.name} — Page {item.pageIndex + 1} of {item.totalPdfPages}
                        </span>
                      </div>
                      {item.dataUrl ? (
                        <iframe
                          title={`${item.name} page ${item.pageIndex + 1}`}
                          src={`${item.dataUrl}#page=${item.pageIndex + 1}&toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                          style={{
                            width: '100%',
                            flex: 1,
                            border: 'none',
                            pointerEvents: 'none',
                            background: '#ffffff'
                          }}
                        />
                      ) : (
                        <div style={{ padding: '16px', fontSize: '12px', color: '#334155', whiteSpace: 'pre-wrap' }}>
                          {item.textExcerpt || `Embedded PDF Page ${item.pageIndex + 1} of ${item.totalPdfPages}`}
                        </div>
                      )}
                    </div>
                  );
                }

                return null;
              })}
            </div>

            {signatureItem && (
              <div className="a4-signatures-footer" style={{ paddingTop: '14px' }}>
                <span className="a4-sig-static">{signatureItem.leftLabel}</span>
                <span className="a4-sig-static">{signatureItem.rightLabel}</span>
              </div>
            )}

            <div className="a4-page-footer-num">
              Page {pg.pageNumber} of {pg.totalPages}
            </div>
          </section>
        );
      })}
    </div>
  );
}
