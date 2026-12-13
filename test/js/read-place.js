'use strict';

/* Store source paragraph and its character offset, independent of screen pagination.
   Measure the laid-out text directly so open toolbars and page animations do not affect the result. */
function rqParagraphAnchor(paragraph, offset) {
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (offset < node.length) return {node, offset};
    offset -= node.length;
  }
  return null;
}
function rqLocateReadingAnchor() {
  const content = el('content'), viewer = el('viewer');
  if (!R.layoutKey || !viewer.clientHeight) return null;
  const vertical = rqScrollMode();
  const edge = vertical ? viewer.getBoundingClientRect().top + 1
    : content.getBoundingClientRect().left + R.page * R.step + 1;
  const afterEdge = rects => {
    const rect = rects[rects.length - 1];
    return !!rect && (vertical ? rect.bottom : rect.right) > edge;
  };
  const blocks = content.children;
  let left = 0, right = blocks.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (afterEdge(blocks[mid].getClientRects())) right = mid;
    else left = mid + 1;
  }
  for (let i = left; i < blocks.length; i++) {
    const p = blocks[i];
    if (i < 2) return null; /* The book title and byline precede the imported text. */
    const len = p.textContent.length;
    if (!len || !afterEdge(p.getClientRects())) continue;
    const range = document.createRange();
    let start = 0, end = len;
    while (start < end) {
      const mid = Math.floor((start + end) / 2);
      const a = rqParagraphAnchor(p, mid);
      range.setStart(a.node, a.offset);
      range.setEnd(a.node, a.offset + 1);
      if (afterEdge(range.getClientRects())) end = mid;
      else start = mid + 1;
    }
    if (start < len) return {...rqParagraphAnchor(p, start), index:i};
  }
  return null;
}
function rqPlacePreview(blocks, index, offset) {
  const paragraph = blocks[index];
  let text = paragraph.textContent.slice(Math.max(0, offset - 160), offset);
  for (let i = index - 1; i >= 2 && text.length < 160; i--) {
    text = blocks[i].textContent.slice(-160) + ' ' + text;
  }
  text = text.replace(/[\u2060-\u2064]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= 136) return text;
  const tail = text.slice(-136);
  return '…' + tail.slice(tail.indexOf(' ') + 1);
}
function rqCapturePlace() {
  if (R.mode !== 'text') return null;
  const kept = R.anc?.page === R.page ? R.anc.a : null;
  const a = !rqScrollMode() && kept?.node.isConnected ? kept : rqLocateReadingAnchor();
  if (!a) return null;
  const blocks = el('content').children;
  const index = a.index ?? Array.prototype.indexOf.call(blocks, a.node.parentElement.closest('p'));
  const start = R.readOffsets?.[index - 2];
  if (start == null) return null;
  const paragraph = blocks[index];
  const range = document.createRange();
  range.setStart(paragraph, 0);
  range.setEnd(a.node, a.offset);
  const offset = range.toString().length;
  let chapter = '', chapterStart = -1;
  for (const entry of tocOf(R.book)) {
    if (Number.isFinite(entry.off) && entry.off <= start && entry.off >= chapterStart) {
      chapter = String(entry.t || '').slice(0, 160);
      chapterStart = entry.off;
    }
  }
  return {start, offset, chapter, preview: rqPlacePreview(blocks, index, offset)};
}
function rqResolvePlace(place) {
  if (!place || !Number.isSafeInteger(place.start) || place.start < 0 ||
      !Number.isSafeInteger(place.offset) || place.offset < 0) return null;
  const index = (R.readOffsets || []).indexOf(place.start);
  const paragraph = index >= 0 ? el('content').children[index + 2] : null;
  return paragraph ? rqParagraphAnchor(paragraph, place.offset) : null;
}

function rqReadingPage() {
  return R.mode === 'pdf' && P.shown >= 0 ? P.shown : R.page;
}
function rqJumpFromReading(page) {
  if (page === rqReadingPage()) return;
  if (!R.readingReturn) {
    R.readingReturn = {page: rqReadingPage(), place: rqCapturePlace(),
      scrollTop: rqScrollMode() ? el('viewer').scrollTop : null};
    showJumpBack(R.readingReturn.page);
  }
  jumpTo(page);
  placeJumpBack();
}
function rqReturnToReading() {
  const origin = R.readingReturn;
  if (!origin) return false;
  hideJumpBack();
  bfReset();
  const anchor = R.mode === 'text' ? rqResolvePlace(origin.place) : null;
  const page = anchor ? pageOfAnchor(anchor) : -1;
  jumpTo(page >= 0 ? page : origin.page);
  if (anchor && page >= 0) R.anc = {a:anchor, page:R.page};
  if (rqScrollMode()) {
    if (anchor && page >= 0) rqScrollToAnchor(anchor);
    else if (origin.scrollTop != null) {
      const viewer = el('viewer');
      viewer.scrollTop = origin.scrollTop;
      R.progTop = viewer.scrollTop;
    }
    rqScrollPosSync(false);
  }
  if (R.mode === 'text') persistPage();
  return true;
}

/* A chapter target is local to this session. Keep the outline entry so layout changes can move its page. */
function rqChapterOffer() {
  const row = el('chapterSession');
  const chapters = R?.book && readerIsOpen() ? tocOf(R.book) : [];
  row.hidden = !chapters.length;
  if (row.hidden) return;
  const button = el('chapterSessionBtn'), info = el('chapterSessionTime');
  const page = rqReadingPage(), located = chapters.map(entry => ({entry, page:tocPg(R.book, entry)}))
    .sort((a,b) => a.page - b.page);
  const next = located.find(item => item.page > page);
  const end = next ? next.page : R.pageCount;
  button.textContent = R.chapterGoal ? 'Отменить цель' : 'Читать до конца главы';
  const duration = rxDur(rxMinPages(end - page));
  info.textContent = R.chapterGoal ? 'До конца выбранной главы' : (duration.startsWith('меньше') ? 'Меньше минуты' : 'Около ' + duration);
  button.onclick = () => {
    const starting = !R.chapterGoal;
    R.chapterGoal = starting ? {next:next?.entry || null, top:el('viewer').scrollTop} : null;
    rqChapterOffer();
    if (starting) {
      el('sheet').classList.add('hidden');
      flashMsg('До конца главы', {kind:'info', icon:'flag'});
    }
  };
}
function rqChapterAdvance(from, to) {
  const goal = R.chapterGoal;
  if (!goal || to <= from) return;
  const end = goal.next ? tocPg(R.book, goal.next) : R.pageCount;
  if (from < end && to >= end) rqChapterComplete();
}
function rqChapterScrolled(top, moved) {
  const goal = R.chapterGoal;
  if (!goal?.next) return;
  const previous = goal.top;
  goal.top = top;
  if (!moved || top <= previous) return;
  const chapter = tocOf(R.book).indexOf(goal.next);
  const title = el('content').querySelector('p[data-toc="' + chapter + '"]');
  const y = title ? title.getBoundingClientRect().top - el('content').getBoundingClientRect().top
    : tocPg(R.book, goal.next) * R.step;
  const end = Math.min(R.scrollMax, y);
  if (previous < end - 1 && top >= end - 1) rqChapterComplete();
}
function rqChapterComplete() {
  R.chapterGoal = null;
  el('chapterComplete').classList.remove('hidden');
}
el('chapterContinue').onclick = () => el('chapterComplete').classList.add('hidden');
el('chapterStop').onclick = () => closeReader();
