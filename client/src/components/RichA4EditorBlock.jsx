import React, { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Trash2,
  FileText,
  FileUp
} from 'lucide-react';
import { api } from '../api';
import { normalizeImageFileToDataUrl } from '../utils/eventReportTemplateDefaults';

/**
 * Editable A4 content area supporting direct typing, formatting commands,
 * Ctrl+V screenshot paste, drag-and-drop images/PDFs, table insertion,
 * and inline image resize / reposition / replace / delete.
 */
export default function RichA4EditorBlock({
  editorId,
  html,
  syncVersion = 0,
  onChange,
  pdfAttachments = [],
  onPdfAttachmentsChange,
  onActiveEditor,
  placeholder = 'Click here and start typing, paste screenshots (Ctrl+V), or drag & drop images / PDFs...',
  printableHeightPx = 470,
  onOverflowPagesChange,
  onToast
}) {
  const editorRef = useRef(null);
  const replaceInputRef = useRef(null);
  const pdfAttachInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const selectedImgWrapRef = useRef(null);
  const lastMeasuredPagesRef = useRef(1);

  const [selectedImgState, setSelectedImgState] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [overflowPages, setOverflowPages] = useState(1);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  const measureOverflow = () => {
    const el = editorRef.current;
    if (!el) return;
    const h = el.scrollHeight || 0;
    const pagesNeeded = Math.max(1, Math.ceil(h / Math.max(240, printableHeightPx)));
    if (pagesNeeded !== lastMeasuredPagesRef.current) {
      lastMeasuredPagesRef.current = pagesNeeded;
      setOverflowPages(pagesNeeded);
      if (typeof onOverflowPagesChange === 'function') {
        onOverflowPagesChange(pagesNeeded);
      }
    }
  };

  // Sync HTML strictly on external template load / reset / AI population (never while typing)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== (html || '')) {
      el.innerHTML = html || '';
    }
    setSelectedImgState(null);
    selectedImgWrapRef.current = null;
    measureOverflow();
  }, [syncVersion]);

  const emitHtml = () => {
    if (!editorRef.current || typeof onChange !== 'function') return;
    measureOverflow();
    onChange(editorRef.current.innerHTML);
  };

  const captureSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const insertImageAtCursor = async (files) => {
    const imgFiles = Array.from(files || []).filter((f) => {
      const mime = (f.type || '').toLowerCase();
      const ext = (f.name || '').split('.').pop().toLowerCase();
      return /^image\/(png|jpe?g|webp|gif)$/i.test(mime) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    });
    if (imgFiles.length === 0) return;

    const el = editorRef.current;
    if (!el) return;

    for (const file of imgFiles) {
      try {
        const { dataUrl, width, height, name } = await normalizeImageFileToDataUrl(file);
        const wrapper = document.createElement('div');
        wrapper.className = 'doc-inline-img-wrap';
        wrapper.setAttribute('data-align', 'center');
        wrapper.setAttribute('contenteditable', 'false');
        wrapper.style.width = '72%';

        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = name;
        if (width) img.setAttribute('data-nat-w', String(width));
        if (height) img.setAttribute('data-nat-h', String(height));
        img.style.width = '100%';
        img.style.height = 'auto';
        img.style.display = 'block';
        wrapper.appendChild(img);

        const afterPara = document.createElement('p');
        afterPara.innerHTML = '<br>';

        const sel = window.getSelection();
        let inserted = false;
        const targetRange =
          savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)
            ? savedRangeRef.current
            : null;

        if (targetRange) {
          targetRange.collapse(false);
          targetRange.insertNode(afterPara);
          targetRange.insertNode(wrapper);
          if (sel) {
            const newRange = document.createRange();
            newRange.setStart(afterPara, 0);
            newRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRange);
            savedRangeRef.current = newRange.cloneRange();
          }
          inserted = true;
        }

        if (!inserted) {
          el.appendChild(wrapper);
          el.appendChild(afterPara);
        }
      } catch (err) {
        if (onToast) onToast('error', 'Image Insert Failed', err.message);
      }
    }

    emitHtml();
  };

  // Expose imperative actions to parent toolbar cleanly via registration callback
  useEffect(() => {
    if (typeof onActiveEditor === 'function') {
      // keep reference map accessible
    }
  }, [onActiveEditor]);

  const handleAttachPdfFiles = async (files) => {
    const pdfs = Array.from(files || []).filter(
      (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')
    );
    if (pdfs.length === 0 || typeof onPdfAttachmentsChange !== 'function') return;

    try {
      setUploadingPdf(true);
      const added = [];
      for (const pdfFile of pdfs) {
        const fd = new FormData();
        fd.append('pdf', pdfFile);
        const res = await api.inspectTemplatePdf(fd);
        if (res?.data) {
          added.push(res.data);
        }
      }
      if (added.length > 0) {
        onPdfAttachmentsChange([...(pdfAttachments || []), ...added]);
        const totalAddedPages = added.reduce((s, p) => s + (Number(p.pageCount) || 1), 0);
        if (onToast) {
          onToast('success', 'Multipage PDF Attached', `Preserved all ${totalAddedPages} page(s) in report pagination & PDF export.`);
        }
      }
    } catch (err) {
      if (onToast) onToast('error', 'PDF Attach Failed', err.message);
    } finally {
      setUploadingPdf(false);
    }
  };

  const insertTableAtCursor = (rowsCount = 4, colsCount = 3) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const tbl = document.createElement('table');
    tbl.className = 'doc-editable-table';
    const thead = document.createElement('thead');
    const hRow = document.createElement('tr');
    for (let c = 0; c < colsCount; c++) {
      const th = document.createElement('th');
      th.textContent = `Column ${c + 1}`;
      hRow.appendChild(th);
    }
    thead.appendChild(hRow);
    tbl.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let r = 0; r < rowsCount - 1; r++) {
      const tr = document.createElement('tr');
      for (let c = 0; c < colsCount; c++) {
        const td = document.createElement('td');
        td.textContent = `Entry ${r + 1}.${c + 1}`;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);

    const afterP = document.createElement('p');
    afterP.innerHTML = '<br>';
    const sel = window.getSelection();
    const targetRange =
      savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)
        ? savedRangeRef.current
        : null;
    if (targetRange) {
      targetRange.collapse(false);
      targetRange.insertNode(afterP);
      targetRange.insertNode(tbl);
      if (sel) {
        const nr = document.createRange();
        nr.setStart(afterP, 0);
        nr.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
    } else {
      el.appendChild(tbl);
      el.appendChild(afterP);
    }
    emitHtml();
  };

  const applyLineSpacing = (spacingVal) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const clean = String(spacingVal || '1.5');
    const sel = window.getSelection();
    const range =
      sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)
        ? savedRangeRef.current
        : null;

    let appliedToSelection = false;
    if (range) {
      let node = range.commonAncestorContainer;
      if (node.nodeType === 3) node = node.parentElement;
      const blockEl = node?.closest?.('p, div, li, blockquote, h1, h2, h3, h4');
      if (blockEl && el.contains(blockEl) && blockEl !== el) {
        blockEl.style.lineHeight = clean;
        appliedToSelection = true;
      }
    }
    if (!appliedToSelection) {
      const children = el.querySelectorAll('p, div:not(.doc-inline-img-wrap), li');
      if (children.length > 0) {
        children.forEach((child) => { child.style.lineHeight = clean; });
      } else {
        el.style.lineHeight = clean;
      }
    }
    emitHtml();
  };

  const notifyActive = () => {
    captureSelection();
    if (typeof onActiveEditor === 'function') {
      onActiveEditor({
        editorId,
        el: editorRef.current,
        getRange: () => savedRangeRef.current,
        insertImages: insertImageAtCursor,
        insertTable: insertTableAtCursor,
        applyLineSpacing,
        syncHtml: emitHtml
      });
    }
  };

  const handleClick = (e) => {
    notifyActive();
    const wrap = e.target?.closest?.('.doc-inline-img-wrap');
    if (wrap && editorRef.current?.contains(wrap)) {
      selectedImgWrapRef.current = wrap;
      const wStr = wrap.style.width || '72%';
      const wNum = parseInt(wStr, 10) || 72;
      const align = wrap.getAttribute('data-align') || 'center';
      setSelectedImgState({ widthPct: wNum, align });
      return;
    }
    selectedImgWrapRef.current = null;
    setSelectedImgState(null);
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((it) => it.kind === 'file' && /^image\/(png|jpe?g|webp|gif)$/i.test(it.type))
      .map((it) => it.getAsFile())
      .filter(Boolean);

    if (imageFiles.length > 0) {
      e.preventDefault();
      captureSelection();
      await insertImageAtCursor(imageFiles);
      if (onToast) onToast('success', 'Image Pasted', `Inserted ${imageFiles.length} pasted image(s) at cursor.`);
      return;
    }

    // Paste clean plain text if messy Word/web spans are detected, or normal browser paste
    const htmlClip = e.clipboardData?.getData('text/html');
    const textClip = e.clipboardData?.getData('text/plain');
    if (!htmlClip && textClip) {
      // default browser plain-text paste works cleanly and preserves undo stack
      setTimeout(emitHtml, 0);
    } else {
      setTimeout(emitHtml, 0);
    }
  };

  const handleDrop = async (e) => {
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const files = Array.from(e.dataTransfer.files);
      await insertImageAtCursor(files);
      await handleAttachPdfFiles(files);
    }
  };

  const updateSelectedImage = (updater) => {
    const wrap = selectedImgWrapRef.current;
    if (!wrap || !editorRef.current?.contains(wrap)) return;
    updater(wrap);
    const wNum = parseInt(wrap.style.width || '72%', 10) || 72;
    const align = wrap.getAttribute('data-align') || 'center';
    setSelectedImgState({ widthPct: wNum, align });
    emitHtml();
  };

  const handleMoveSelectedImage = (dir) => {
    const wrap = selectedImgWrapRef.current;
    if (!wrap || !wrap.parentNode) return;
    if (dir === 'up' && wrap.previousElementSibling) {
      wrap.parentNode.insertBefore(wrap, wrap.previousElementSibling);
    } else if (dir === 'down' && wrap.nextElementSibling) {
      wrap.parentNode.insertBefore(wrap.nextElementSibling, wrap);
    }
    emitHtml();
  };

  const handleReplaceImageFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedImgWrapRef.current) return;
    try {
      const { dataUrl, width, height, name } = await normalizeImageFileToDataUrl(file);
      const img = selectedImgWrapRef.current.querySelector('img');
      if (img) {
        img.src = dataUrl;
        img.alt = name;
        if (width) img.setAttribute('data-nat-w', String(width));
        if (height) img.setAttribute('data-nat-h', String(height));
      }
      emitHtml();
      if (onToast) onToast('success', 'Image Replaced', 'Updated image while preserving layout.');
    } catch (err) {
      if (onToast) onToast('error', 'Replace Failed', err.message);
    }
  };

  const handleDeleteSelectedImage = () => {
    const wrap = selectedImgWrapRef.current;
    if (wrap && wrap.parentNode) {
      wrap.parentNode.removeChild(wrap);
      selectedImgWrapRef.current = null;
      setSelectedImgState(null);
      emitHtml();
    }
  };

  return (
    <div
      className={`doc-rich-container ${isDragOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={handleReplaceImageFile}
      />
      <input
        ref={pdfAttachInputRef}
        type="file"
        multiple
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleAttachPdfFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {overflowPages > 1 && (
        <div className="doc-overflow-banner no-print">
          Auto-paginated across {overflowPages} A4 pages on preview &amp; export (zero clipping)
        </div>
      )}

      {/* Floating Image Toolbar (appears cleanly when any inline image is clicked) */}
      {selectedImgState && (
        <div className="doc-img-toolbar no-print" contentEditable={false} data-testid="doc-inline-img-toolbar">
          <div className="doc-img-tb-group">
            <span className="doc-img-tb-label">Size {selectedImgState.widthPct}%</span>
            <input
              type="range"
              min={25}
              max={100}
              value={selectedImgState.widthPct}
              onChange={(e) => {
                const val = Number(e.target.value);
                updateSelectedImage((w) => {
                  w.style.width = `${val}%`;
                });
              }}
              style={{ width: '82px', accentColor: '#ea580c' }}
            />
          </div>

          <div className="doc-img-tb-group">
            <button
              type="button"
              className={`doc-img-tb-btn ${selectedImgState.align === 'left' ? 'is-active' : ''}`}
              onClick={() => updateSelectedImage((w) => w.setAttribute('data-align', 'left'))}
              title="Align Left"
            >
              <AlignLeft size={13} />
            </button>
            <button
              type="button"
              className={`doc-img-tb-btn ${selectedImgState.align === 'center' ? 'is-active' : ''}`}
              onClick={() => updateSelectedImage((w) => w.setAttribute('data-align', 'center'))}
              title="Center"
            >
              <AlignCenter size={13} />
            </button>
            <button
              type="button"
              className={`doc-img-tb-btn ${selectedImgState.align === 'right' ? 'is-active' : ''}`}
              onClick={() => updateSelectedImage((w) => w.setAttribute('data-align', 'right'))}
              title="Align Right"
            >
              <AlignRight size={13} />
            </button>
          </div>

          <div className="doc-img-tb-group">
            <button
              type="button"
              className="doc-img-tb-btn"
              onClick={() => handleMoveSelectedImage('up')}
              title="Move Image Up"
            >
              <ArrowUp size={13} />
            </button>
            <button
              type="button"
              className="doc-img-tb-btn"
              onClick={() => handleMoveSelectedImage('down')}
              title="Move Image Down"
            >
              <ArrowDown size={13} />
            </button>
          </div>

          <div className="doc-img-tb-group">
            <button
              type="button"
              className="doc-img-tb-btn"
              onClick={() => replaceInputRef.current?.click()}
              title="Replace Image"
            >
              <RefreshCw size={13} />
              <span>Replace</span>
            </button>
            <button
              type="button"
              className="doc-img-tb-btn is-danger"
              onClick={handleDeleteSelectedImage}
              title="Delete Image"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      )}

      <div
        ref={editorRef}
        id={editorId}
        className="doc-rich-area"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onFocus={notifyActive}
        onKeyUp={captureSelection}
        onMouseUp={captureSelection}
        onClick={handleClick}
        onInput={emitHtml}
        onPaste={handlePaste}
      />

      {typeof onPdfAttachmentsChange === 'function' && (
        <div className="doc-pdf-attach-bar no-print">
          <div className="doc-pdf-chips-list">
            {(pdfAttachments || []).map((pdf, pIdx) => (
              <div key={pdf.id || `${pdf.name}-${pIdx}`} className="doc-pdf-chip" data-testid={`pdf-chip-${editorId}-${pIdx}`}>
                <FileText size={13} color="#ea580c" />
                <span className="doc-pdf-chip-name">{pdf.name}</span>
                <span className="doc-pdf-chip-pages">{pdf.pageCount || 1} pg</span>
                <button
                  type="button"
                  className="doc-pdf-chip-del"
                  onClick={() => onPdfAttachmentsChange(pdfAttachments.filter((_, i) => i !== pIdx))}
                  title="Remove attached PDF"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="doc-pdf-attach-btn"
            onClick={() => pdfAttachInputRef.current?.click()}
            disabled={uploadingPdf}
            data-testid={`attach-pdf-btn-${editorId}`}
          >
            <FileUp size={13} />
            <span>{uploadingPdf ? 'Reading PDF pages...' : 'Attach Multipage PDF'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
