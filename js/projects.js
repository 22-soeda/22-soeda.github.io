// data/projects.json から PROJECTS のカードを作る。カード全体が記事へのリンク
(function () {
  'use strict';

  function hasDotArt(project) {
    return Boolean(project.thumbRetro && String(project.thumbRetro).trim() !== '');
  }

  // 写真は 4:3 に切りそろえてある。枠からわずかにずれる分は CSS の object-fit: cover で切る。
  // ドット絵があるものは data-dot-src に入れておき、js/home.js が切り替える
  function buildThumbnail(project) {
    const frame = document.createElement('div');
    frame.className = 'project-card__thumb';

    const img = document.createElement('img');
    img.alt = ''; // カードの題名を読み上げるので、画像の説明は重ねない
    img.loading = 'lazy';
    img.decoding = 'async';
    img.dataset.photoSrc = project.thumbModern;

    const showDotArt = hasDotArt(project) && document.body.classList.contains('is-dot');
    if (hasDotArt(project)) {
      frame.classList.add('has-dot-art');
      img.dataset.dotSrc = project.thumbRetro;
    }
    img.src = showDotArt ? project.thumbRetro : project.thumbModern;

    frame.appendChild(img);
    return frame;
  }

  function buildBadges(badges) {
    const row = document.createElement('p');
    row.className = 'project-card__badges';
    badges.forEach(function (text) {
      const badge = document.createElement('span');
      badge.textContent = text;
      row.appendChild(badge);
    });
    return row;
  }

  function buildCard(project) {
    const card = document.createElement('a');
    card.className = 'card project-card';
    card.href = project.href;

    const body = document.createElement('div');
    body.className = 'project-card__body';

    const title = document.createElement('h3');
    title.textContent = project.title;
    body.appendChild(title);

    const summary = document.createElement('p');
    summary.textContent = project.summary;
    body.appendChild(summary);

    if (Array.isArray(project.badges) && project.badges.length > 0) {
      body.appendChild(buildBadges(project.badges));
    }

    card.appendChild(buildThumbnail(project));
    card.appendChild(body);
    return card;
  }

  function renderProjects() {
    const grid = document.getElementById('projects-grid');
    if (!grid) return;

    fetch('data/projects.json')
      .then(function (response) {
        if (!response.ok) throw new Error('Failed to load projects: ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (!Array.isArray(data.projects)) return;
        grid.replaceChildren();
        data.projects.forEach(function (project) {
          if (!project.href || !project.title) return;
          grid.appendChild(buildCard(project));
        });
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderProjects);
  } else {
    renderProjects();
  }
})();
