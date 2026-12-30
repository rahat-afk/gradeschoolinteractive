(() => {
  const hub = document.querySelector('#course-hub');
  const workspace = document.querySelector('#grading-workspace');
  const status = document.querySelector('#workspace-status');
  const selector = document.querySelector('#workspace-phase');
  const container = document.querySelector('#workspace-lessons');
  const previous = document.querySelector('#workspace-previous');
  const next = document.querySelector('#workspace-next');
  const certification = document.querySelector('#workspace-certification');
  const links = [...hub.querySelectorAll('.card, .certification-link')];
  const lessons = links.map((link, index) => ({
    url: link.href,
    title: link.querySelector('.title')?.textContent || 'Final Certification Project',
    phase: index + 1
  }));

  let active;
  let original;
  let uploadVersion = 0;
  let pendingUpload = 0;
  let error = '';

  const phaseHash = phase => '#phase-' + phase;

  function updateStatus() {
    certification.hidden = active?.phase !== 10 || !original;
    if (error) {
      status.textContent = error;
    } else if (original) {
      status.textContent = 'Shared image active. Your image and grades stay in this tab while the course is open.';
    } else {
      status.textContent = 'Upload a browser-supported image in Phase 1 to carry your grade through all ten phases.';
    }
  }

  function refreshThrough(phase) {
    if (!original) return;

    let input = original;
    for (const lesson of lessons.slice(0, phase)) {
      if (!lesson.adapter) continue;

      const reset = lesson.uploadVersion !== uploadVersion;
      if (reset || lesson.input !== input) {
        lesson.adapter.setInput(input, original, reset);
        lesson.uploadVersion = uploadVersion;
        lesson.input = input;
        lesson.dirty = true;
      }
      if (lesson.dirty) {
        lesson.output = lesson.adapter.output(input);
        lesson.dirty = false;
      }
      input = lesson.output;
    }
  }

  async function uploadImage(file, width, height) {
    const request = ++pendingUpload;
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (request !== pendingUpload) return;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', {alpha: false});
        const scale = Math.min(width / bitmap.width, height / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
        original = ctx.getImageData(0, 0, width, height);
        ++uploadVersion;
        error = '';
        refreshThrough(active?.phase || 1);
      } finally {
        bitmap.close();
      }
    } catch {
      if (request === pendingUpload) {
        error = 'This image could not be opened. Try an exported JPEG, PNG, or WebP.';
      }
    }
    updateStatus();
  }

  function loadLesson(lesson) {
    const frame = document.createElement('iframe');
    frame.title = lesson.title;
    frame.dataset.phase = lesson.phase;
    frame.src = lesson.url;
    lesson.frame = frame;
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument;
      lesson.adapter = frame.contentWindow.sharedGrade;
      if (!lesson.adapter) return;

      const wrap = doc.querySelector('.wrap');
      const resize = () => {
        if (!frame.hidden) frame.style.height = Math.ceil(wrap.getBoundingClientRect().bottom) + 'px';
      };
      lesson.resizeObserver = new ResizeObserver(resize);
      lesson.resizeObserver.observe(wrap);
      lesson.resize = resize;

      doc.addEventListener('input', event => {
        if (event.target.matches('input[type="range"]')) lesson.dirty = true;
      });
      doc.addEventListener('click', event => {
        if (event.target.closest('#resetBtn')) lesson.dirty = true;
        const link = event.target.closest('.lesson-nav a, .certification-card a');
        if (!link) return;
        const destination = lessons.find(item => item.url === link.href);
        event.preventDefault();
        location.hash = destination ? phaseHash(destination.phase) : '';
      });

      const fileInput = doc.querySelector('#fileInput');
      if (lesson.phase === 1 && fileInput) {
        fileInput.accept = 'image/*';
        fileInput.previousSibling.textContent = 'Upload shared image ';
        fileInput.setAttribute('aria-label', 'Upload shared image');
        fileInput.addEventListener('change', event => {
          event.stopImmediatePropagation();
          const file = fileInput.files[0];
          if (!file) return;
          fileInput.value = '';
          const canvas = doc.querySelector('#srcCanvas');
          uploadImage(file, canvas.width, canvas.height);
        }, true);
      }

      if (active) refreshThrough(active.phase);
      resize();
    }, {once: true});
    container.append(frame);
  }

  function showLocation() {
    const match = location.hash.match(/^#phase-(\d+)$/);
    const lesson = match && lessons[Number(match[1]) - 1];
    if (active?.frame) active.frame.hidden = true;
    active = lesson || undefined;
    workspace.hidden = !active;
    hub.hidden = Boolean(active);
    if (!active) return;

    selector.value = lesson.phase;
    previous.hidden = lesson.phase === 1;
    previous.href = phaseHash(lesson.phase - 1);
    next.hidden = lesson.phase === lessons.length;
    next.href = phaseHash(lesson.phase + 1);
    updateStatus();
    if (!lesson.frame) loadLesson(lesson);
    lesson.frame.hidden = false;
    refreshThrough(lesson.phase);
    lesson.resize?.();
    window.scrollTo(0, 0);
  }

  for (const [index, link] of links.entries()) {
    const {phase, title} = lessons[index];
    selector.add(new Option(phase + ' · ' + title, phase));
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      location.hash = phaseHash(phase);
    });
  }
  selector.addEventListener('change', () => { location.hash = phaseHash(selector.value); });
  window.addEventListener('hashchange', showLocation);
  showLocation();
})();
