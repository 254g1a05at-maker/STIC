import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Maximize2,
  RefreshCw,
  Trash2,
  Images
} from 'lucide-react';

const AUTOPLAY_MS = 4000;
const RESUME_DELAY_MS = 2000;
const TRANSITION_MS = 780;

function getVisibleSlidesCount(width, viewMode) {
  if (viewMode === 'mobile' || width < 640) return 1;
  if (width < 1024 && viewMode !== 'desktop') return 2;
  return 3;
}

export default function ShowcasePhotoCarousel({
  photos = [],
  viewMode = 'auto',
  canManage = false,
  paused = false,
  onPreview,
  onReplace,
  onDelete,
  onOpenGallery
}) {
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [slideIdx, setSlideIdx] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [interactionHold, setInteractionHold] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);

  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const snapTimerRef = useRef(null);
  const pointerStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    dx: 0,
    moved: false,
    wasDragged: false
  });

  const count = photos.length;
  const requestedVisible = useMemo(
    () => getVisibleSlidesCount(viewportWidth, viewMode),
    [viewportWidth, viewMode]
  );
  const visibleCount = count > 0 ? Math.min(requestedVisible, count) : requestedVisible;

  // Track viewport size for responsive 3 / 2 / 1 breakpoints
  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Normalize index smoothly on RAF when photo count changes
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (count === 0) {
        setSlideIdx(0);
        return;
      }
      setTransitionEnabled(false);
      setSlideIdx((prev) => ((prev % count) + count) % count);
      requestAnimationFrame(() => setTransitionEnabled(true));
    });
    return () => cancelAnimationFrame(raf);
  }, [count]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    };
  }, []);

  const scheduleAutoplayResume = useCallback(() => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setInteractionHold(true);
    resumeTimerRef.current = setTimeout(() => {
      setInteractionHold(false);
      resumeTimerRef.current = null;
    }, RESUME_DELAY_MS);
  }, []);

  const buffer = Math.max(4, visibleCount + 2);
  const centerOffset = visibleCount === 3 ? 1 : 0;

  // Virtual circular track: [...clonedTail, ...photos, ...clonedHead] (never mutates/duplicates source photos)
  const trackItems = useMemo(() => {
    if (count <= 1) return photos;
    const list = [];
    for (let i = -buffer; i < count + buffer; i += 1) {
      const realIdx = ((i % count) + count) % count;
      list.push({
        photo: photos[realIdx],
        realIdx,
        virtualIdx: i
      });
    }
    return list;
  }, [photos, count, buffer]);

  // Snap silently back into [0, count - 1] once boundary transition completes
  const snapBackIfNeeded = useCallback(
    (idx) => {
      if (count <= 1) return;
      if (idx >= 0 && idx < count) return;
      const wrapped = ((idx % count) + count) % count;
      setTransitionEnabled(false);
      setSlideIdx(wrapped);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitionEnabled(true);
        });
      });
    },
    [count]
  );

  // Trigger boundary snap fallback timer whenever slideIdx leaves [0, count - 1]
  useEffect(() => {
    if (count <= 1) return undefined;
    if (slideIdx < 0 || slideIdx >= count) {
      if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
      snapTimerRef.current = setTimeout(() => {
        snapBackIfNeeded(slideIdx);
      }, TRANSITION_MS + 40);
      return () => {
        if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
      };
    }
    return undefined;
  }, [slideIdx, count, snapBackIfNeeded]);

  const handleTrackTransitionEnd = (e) => {
    if (e.target !== trackRef.current || e.propertyName !== 'transform') return;
    if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    snapBackIfNeeded(slideIdx);
  };

  const stepBy = useCallback(
    (delta) => {
      if (count <= 1) return;
      setTransitionEnabled(true);
      setSlideIdx((prev) => {
        let base = prev;
        // Guard rapid clicks beyond the cloned buffer
        if (base >= count + buffer - 2 || base <= -buffer + 2) {
          base = ((base % count) + count) % count;
        }
        return base + delta;
      });
    },
    [count, buffer]
  );

  const handlePrev = useCallback(() => {
    scheduleAutoplayResume();
    stepBy(-1);
  }, [scheduleAutoplayResume, stepBy]);

  const handleNext = useCallback(() => {
    scheduleAutoplayResume();
    stepBy(1);
  }, [scheduleAutoplayResume, stepBy]);

  const handleDotClick = (targetIdx) => {
    if (count <= 1) return;
    scheduleAutoplayResume();
    const activeReal = ((slideIdx % count) + count) % count;
    if (targetIdx === activeReal) return;

    // Pick shortest circular step so adjacent dots always glide smoothly
    const forward = (targetIdx - activeReal + count) % count;
    const backward = forward - count;
    const bestDelta = Math.abs(forward) <= Math.abs(backward) ? forward : backward;
    stepBy(bestDelta);
  };

  // Autoplay loop every 2000ms when active
  const autoplayActive = count > 1 && !paused && !userPaused && !isHovering && !isDragging && !interactionHold;

  useEffect(() => {
    if (!autoplayActive) return undefined;
    const timer = setInterval(() => {
      stepBy(1);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [autoplayActive, stepBy]);

  // Unified pointer handlers (mouse drag on desktop + touch swipe on mobile)
  const handlePointerDown = (e) => {
    if (count <= 1) return;
    // Ignore button / interactive control clicks inside cards
    if (e.target.closest('button, a, input, select, textarea')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setInteractionHold(true);

    // Ensure slideIndex is normalized inside [0..count-1] before starting drag
    if (slideIdx < 0 || slideIdx >= count) {
      snapBackIfNeeded(slideIdx);
    }

    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      moved: false,
      wasDragged: false
    };
    setIsDragging(true);
    setDragOffsetPx(0);
    if (viewportRef.current?.setPointerCapture) {
      try {
        viewportRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
    }
  };

  const handlePointerMove = (e) => {
    const p = pointerStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (!p.moved && Math.abs(dx) > 6 && Math.abs(dx) >= Math.abs(dy)) {
      p.moved = true;
      p.wasDragged = true;
    }
    if (p.moved) {
      p.dx = dx;
      setDragOffsetPx(dx);
    }
  };

  const finishPointerDrag = (e) => {
    const p = pointerStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;

    p.active = false;
    setIsDragging(false);

    if (viewportRef.current?.releasePointerCapture) {
      try {
        viewportRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }

    const dx = p.dx;
    setDragOffsetPx(0);
    scheduleAutoplayResume();

    const containerWidth = viewportRef.current?.offsetWidth || 900;
    const swipeThreshold = Math.min(68, Math.max(36, containerWidth * 0.12));

    if (p.moved && Math.abs(dx) >= swipeThreshold) {
      stepBy(dx < 0 ? 1 : -1);
    }

    // Clear click-suppression flag after click tick
    if (p.wasDragged) {
      setTimeout(() => {
        pointerStateRef.current.wasDragged = false;
      }, 60);
    }
  };

  const handleCardPreview = (photo) => {
    if (pointerStateRef.current.wasDragged) return;
    if (onPreview) onPreview(photo);
  };

  const handleKeyDown = (e) => {
    if (count <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  };

  if (count === 0) return null;

  const activeRealIdx = ((slideIdx % count) + count) % count;
  const activePhoto = photos[activeRealIdx];

  // Single photo layout: clean centered card without artificial cloning
  if (count === 1) {
    const single = photos[0];
    const title = (single.caption || '').trim() || single.program_name || 'CSE–STIC Highlight';
    const metaLabel = single.program_name
      ? `${single.program_name}${single.program_code ? ` (${single.program_code})` : ''}`
      : 'Photo Gallery Archive';

    return (
      <div className="showcase-carousel-shell" role="region" aria-roledescription="carousel" aria-label="Club Highlights and Showcase Pictures">
        <div className="showcase-single-wrap">
          <article className="showcase-carousel-card is-center">
            <div className="showcase-carousel-media" onClick={() => onPreview?.(single)}>
              <img src={single.photo_url} alt={title} draggable={false} />
              <span className="showcase-carousel-tag">{single.program_code || 'STIC Gallery'}</span>
              <span className="showcase-carousel-expand" aria-hidden="true">
                <Maximize2 size={14} />
              </span>
            </div>
            <div className="showcase-carousel-body">
              <div className="showcase-carousel-meta-text">
                <h4>{title}</h4>
                <p>{metaLabel}</p>
              </div>
              {canManage && (
                <div className="showcase-carousel-admin-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onReplace?.(single)} title="Replace or Edit Photo">
                    <RefreshCw size={13} /> Replace
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete?.(single)} title="Delete Photo">
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              )}
            </div>
          </article>
        </div>
      </div>
    );
  }

  const totalTrackSlots = trackItems.length;
  const leftTrackSlot = buffer + slideIdx - centerOffset;
  const activeTrackSlot = buffer + slideIdx;
  const trackWidthPct = (totalTrackSlots / visibleCount) * 100;
  const baseTranslatePct = (leftTrackSlot / totalTrackSlots) * 100;

  return (
    <div
      className={`showcase-carousel-shell ${isDragging ? 'is-dragging' : ''}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Club Highlights and Showcase Pictures"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {/* Viewport Stage with Prev / Next Arrows */}
      <div className="showcase-carousel-stage">
        <button
          type="button"
          className="showcase-carousel-arrow prev"
          onClick={handlePrev}
          aria-label="Previous highlight photo"
          title="Previous photo"
        >
          <ChevronLeft size={20} />
        </button>

        <div
          ref={viewportRef}
          className="showcase-carousel-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
        >
          <div
            ref={trackRef}
            className={`showcase-carousel-track ${!transitionEnabled || isDragging ? 'is-snapping' : ''}`}
            style={{
              width: `${trackWidthPct}%`,
              transform: `translate3d(calc(-${baseTranslatePct}% + ${dragOffsetPx}px), 0, 0)`
            }}
            onTransitionEnd={handleTrackTransitionEnd}
          >
            {trackItems.map((entry, slotIdx) => {
              const { photo, realIdx, virtualIdx } = entry;
              const rel = slotIdx - activeTrackSlot;
              const isCenter = rel === 0;
              const isAdjacent = visibleCount > 1 && Math.abs(rel) === 1;
              const slideDepthClass = isCenter
                ? 'is-center'
                : isAdjacent
                ? rel < 0
                  ? 'is-side is-side-left'
                  : 'is-side is-side-right'
                : 'is-far';

              const title = (photo.caption || '').trim() || photo.program_name || `STIC Moment #${realIdx + 1}`;
              const subline = photo.program_name
                ? `${photo.program_name}${photo.program_code ? ` · ${photo.program_code}` : ''}`
                : 'Club Photo Gallery';

              return (
                <div
                  key={`${photo.id ?? 'p'}-v${virtualIdx}`}
                  className={`showcase-carousel-slide ${slideDepthClass}`}
                  style={{ width: `${100 / totalTrackSlots}%` }}
                >
                  <article className={`showcase-carousel-card ${isCenter ? 'is-center' : ''}`}>
                    <div
                      className="showcase-carousel-media"
                      onClick={() => {
                        if (pointerStateRef.current.wasDragged) return;
                        if (!isCenter && Math.abs(rel) >= 1) {
                          scheduleAutoplayResume();
                          stepBy(rel);
                          return;
                        }
                        handleCardPreview(photo);
                      }}
                      title={isCenter ? 'Click to open fullscreen preview' : 'Click to bring forward'}
                    >
                      <img
                        src={photo.photo_url}
                        alt={title}
                        loading="eager"
                        decoding="async"
                        draggable={false}
                      />
                      <span className="showcase-carousel-tag">
                        {photo.program_code || 'Gallery'}
                      </span>
                      <span className="showcase-carousel-expand" aria-hidden="true">
                        <Maximize2 size={14} />
                      </span>
                    </div>

                    <div className="showcase-carousel-body">
                      <div className="showcase-carousel-meta-text">
                        <h4 title={title}>{title}</h4>
                        <p title={subline}>{subline}</p>
                      </div>

                      {canManage && (
                        <div className="showcase-carousel-admin-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              scheduleAutoplayResume();
                              onReplace?.(photo);
                            }}
                            title="Replace or edit photo details"
                          >
                            <RefreshCw size={12} /> Replace
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              scheduleAutoplayResume();
                              onDelete?.(photo);
                            }}
                            title="Delete photo from gallery"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="showcase-carousel-arrow next"
          onClick={handleNext}
          aria-label="Next highlight photo"
          title="Next photo"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Bottom Interactive Controls: Counter, Pagination Dots, Play/Pause, Gallery Sync Link */}
      <div className="showcase-carousel-controls">
        <div className="showcase-carousel-status tabular-nums">
          <span className="showcase-counter-pill">
            {String(activeRealIdx + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
          </span>
          {activePhoto?.program_name && (
            <span className="showcase-active-label" title={activePhoto.program_name}>
              {activePhoto.program_name}
            </span>
          )}
        </div>

        <div className="showcase-carousel-dots" role="tablist" aria-label="Choose showcase photo">
          {photos.map((photo, idx) => {
            const isActive = idx === activeRealIdx;
            return (
              <button
                key={photo.id ?? idx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`View photo ${idx + 1} of ${count}`}
                className={`showcase-dot ${isActive ? 'active' : ''}`}
                onClick={() => handleDotClick(idx)}
              />
            );
          })}
        </div>

        <div className="showcase-carousel-right-controls">
          <button
            type="button"
            className={`btn btn-outline btn-sm showcase-pause-btn ${userPaused ? 'is-paused' : ''}`}
            onClick={() => {
              if (resumeTimerRef.current) {
                clearTimeout(resumeTimerRef.current);
                resumeTimerRef.current = null;
              }
              setInteractionHold(false);
              setUserPaused((prev) => !prev);
            }}
            aria-pressed={userPaused}
            title={userPaused ? 'Resume automatic slideshow' : 'Pause automatic slideshow'}
          >
            {userPaused ? <Play size={13} /> : <Pause size={13} />}
            <span>{userPaused ? 'Resume' : interactionHold ? 'Resuming...' : 'Pause'}</span>
          </button>

          {onOpenGallery && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onOpenGallery}
              title="Open full Photo Gallery manager"
            >
              <Images size={13} />
              <span>Gallery ({count})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
