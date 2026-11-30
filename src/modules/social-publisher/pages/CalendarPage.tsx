/**
 * DingDong — Content Calendar (Month & Week Views)
 *
 * - Colour-coded by post status (Published, Scheduled, Needs attention, Draft)
 * - Drag-and-drop rescheduling of scheduled posts on desktop
 * - Tap-to-reschedule modal on mobile & desktop
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ChevronLeft, ChevronRight, GripVertical, Plus } from 'lucide-react';
import { formatSaDateTime } from '../../../shared/entitlements.ts';
import type { PostRecord } from '../../../shared/types.ts';
import { Button, Input, Modal, StatusIndicator, Surface } from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';

function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getStatusBlockClass(status: PostRecord['status']): string {
  switch (status) {
    case 'published':
      return 'bg-emerald-50 border-emerald-200 text-emerald-900';
    case 'scheduled':
      return 'bg-amber-50 border-amber-200 text-amber-900';
    case 'failed':
    case 'partial_failure':
      return 'bg-red-50 border-red-200 text-red-900';
    default:
      return 'bg-slate-50 border-slate-200 text-slate-700';
  }
}

export function CalendarPage() {
  const { activeWorkspace, canEdit, posts, reschedulePost, cancelScheduledPost } = useApp();
  const navigate = useNavigate();

  const [view, setView] = useState<'month' | 'week'>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [draggingPostId, setDraggingPostId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const [selectedPost, setSelectedPost] = useState<PostRecord | null>(null);
  const [rescheduleInput, setRescheduleInput] = useState('');

  const postsByDay = useMemo(() => {
    const map: Record<string, PostRecord[]> = {};
    for (const p of posts) {
      if (p.status === 'cancelled') continue;
      const iso = p.scheduledAt || p.createdAt;
      const key = toDateKey(new Date(iso));
      if (!map[key]) map[key] = [];
      map[key].push(p);
    }
    return map;
  }, [posts]);

  const calendarDays = useMemo(() => {
    if (view === 'week') {
      const start = new Date(cursorDate);
      const dayOfWeek = (start.getDay() + 6) % 7; // Monday start (SA convention)
      start.setDate(start.getDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return { date: d, inCurrentMonth: true };
      });
    }

    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday start
    const gridStart = new Date(year, month, 1 - startOffset);

    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return { date: d, inCurrentMonth: d.getMonth() === month };
    });
  }, [cursorDate, view]);

  const moveCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === 'month') {
      next.setMonth(next.getMonth() + dir);
    } else {
      next.setDate(next.getDate() + dir * 7);
    }
    setCursorDate(next);
  };

  const handleDropOnDay = async (targetDate: Date) => {
    setDragOverDay(null);
    if (!draggingPostId || !canEdit) return;
    const post = posts.find((p) => p.id === draggingPostId);
    setDraggingPostId(null);
    if (!post || post.status !== 'scheduled') return;

    const oldDate = post.scheduledAt ? new Date(post.scheduledAt) : new Date();
    const nextDate = new Date(targetDate);
    nextDate.setHours(oldDate.getHours(), oldDate.getMinutes(), 0, 0);
    await reschedulePost(post.id, nextDate.toISOString());
  };

  const openPostModal = (post: PostRecord) => {
    setSelectedPost(post);
    const base = post.scheduledAt ? new Date(post.scheduledAt) : new Date(Date.now() + 3600_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    setRescheduleInput(
      `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${pad(base.getHours())}:${pad(base.getMinutes())}`
    );
  };

  if (!activeWorkspace) return null;

  const headerLabel = new Intl.DateTimeFormat('en-ZA', {
    month: 'long',
    year: 'numeric',
  }).format(cursorDate);
  const todayKey = toDateKey(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Content Calendar</h1>
          <p className="text-sm text-slate-600 mt-1">
            Drag any scheduled post to a new date, or tap a post to change its time (
            {activeWorkspace.timezone}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setView('month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                view === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setView('week')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                view === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Week
            </button>
          </div>

          {canEdit && (
            <Button size="sm" onClick={() => navigate('/create')}>
              <Plus className="w-4 h-4" />
              Schedule
            </Button>
          )}
        </div>
      </div>

      {/* Calendar Controls & Legend */}
      <Surface className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => moveCursor(-1)}
              aria-label="Previous period"
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-sm font-semibold text-slate-900 min-w-[140px] text-center">
              {headerLabel}
            </h2>
            <button
              type="button"
              onClick={() => moveCursor(1)}
              aria-label="Next period"
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <Button size="sm" variant="ghost" onClick={() => setCursorDate(new Date())}>
              Today
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              Published
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
              Scheduled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
              Needs attention
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" />
              Draft
            </span>
          </div>
        </div>

        {/* Day-of-week header */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-500">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="py-2 border-r last:border-r-0 border-slate-200">
              {d}
            </div>
          ))}
        </div>

        {/* Grid Cells */}
        <div className="grid grid-cols-7">
          {calendarDays.map(({ date, inCurrentMonth }) => {
            const key = toDateKey(date);
            const dayPosts = postsByDay[key] ?? [];
            const isToday = key === todayKey;
            const isOver = dragOverDay === key;

            return (
              <div
                key={key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverDay(key);
                }}
                onDragLeave={() => setDragOverDay(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleDropOnDay(date);
                }}
                className={`min-h-[104px] sm:min-h-[124px] p-1.5 sm:p-2 border-b border-r border-slate-200 transition-colors ${
                  !inCurrentMonth ? 'bg-slate-50/70 text-slate-400' : 'bg-white'
                } ${isOver ? 'bg-[var(--color-brand-tint)] ring-2 ring-inset ring-[var(--color-brand)]' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isToday
                        ? 'font-bold text-white bg-[var(--color-brand)] px-1.5 py-0.5 rounded'
                        : 'font-medium text-slate-700'
                    }`}
                  >
                    {date.getDate()}
                  </span>
                </div>

                <div className="space-y-1">
                  {dayPosts.map((post) => {
                    const draggable = canEdit && post.status === 'scheduled';
                    return (
                      <button
                        key={post.id}
                        type="button"
                        draggable={draggable}
                        onDragStart={() => setDraggingPostId(post.id)}
                        onDragEnd={() => {
                          setDraggingPostId(null);
                          setDragOverDay(null);
                        }}
                        onClick={() => openPostModal(post)}
                        className={`w-full text-left px-1.5 py-1 rounded border text-[11px] leading-tight transition-transform hover:scale-[1.01] cursor-pointer flex items-start gap-1 ${getStatusBlockClass(
                          post.status
                        )}`}
                      >
                        {draggable && <GripVertical className="w-3 h-3 shrink-0 mt-0.5 opacity-60" />}
                        <span className="truncate font-medium">
                          {post.mediaTitle || post.mainCaption.slice(0, 24)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Surface>

      {/* Tap / Click Reschedule & Inspect Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost?.mediaTitle || 'Post Details'}
        subtitle={
          selectedPost?.scheduledAt
            ? `Scheduled for ${formatSaDateTime(selectedPost.scheduledAt, activeWorkspace.timezone)}`
            : undefined
        }
      >
        {selectedPost && (
          <div className="space-y-4">
            <StatusIndicator status={selectedPost.status} />
            <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {selectedPost.mainCaption}
            </p>

            {selectedPost.status === 'scheduled' && canEdit && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <Input
                  label={`Move to new date & time (${activeWorkspace.timezone})`}
                  type="datetime-local"
                  value={rescheduleInput}
                  onChange={(e) => setRescheduleInput(e.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await cancelScheduledPost(selectedPost.id);
                      setSelectedPost(null);
                    }}
                  >
                    Cancel Schedule
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await reschedulePost(
                        selectedPost.id,
                        new Date(rescheduleInput).toISOString()
                      );
                      setSelectedPost(null);
                    }}
                  >
                    <CalendarClock className="w-4 h-4" />
                    Save New Time
                  </Button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedPost(null)}>
                Close
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setSelectedPost(null);
                  navigate('/posts');
                }}
              >
                Open in Posts
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
