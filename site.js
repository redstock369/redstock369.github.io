  // Sticky-nav border
  const nav = document.getElementById('nav');
  addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

  // Fade-in on scroll
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // Project filters
  document.querySelectorAll('.filters button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.filters button').forEach(x => x.classList.toggle('on', x === b));
    const f = b.dataset.f;
    document.querySelectorAll('.card').forEach(c => {
      const show = f === 'all' || c.dataset.c.split(' ').includes(f);
      c.classList.toggle('hide', !show);
      if (show) c.classList.add('in');
    });
    fitGrid();
  }));

  // A lone card on the last row spans the full width instead of leaving a gap
  function fitGrid() {
    const g = document.querySelector('.grid'); if (!g) return;
    const cards = [...g.querySelectorAll('.card')];
    cards.forEach(c => c.classList.remove('wide'));
    if (getComputedStyle(g).display !== 'grid') return;
    const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    const vis = cards.filter(c => !c.classList.contains('hide'));
    if (cols > 1 && vis.length % cols === 1) vis[vis.length - 1].classList.add('wide');
  }
  fitGrid();
  addEventListener('resize', fitGrid, { passive: true });

/* Contact form: GitHub Pages has no form backend, so the form opens the visitor's email app with the message filled in. */
(function () {
  var f = document.getElementById('contact-form');
  if (!f) return;
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = function (n) { return (f.elements[n] && f.elements[n].value || '').trim(); };
    var body = v('message') + '\n\n— ' + v('name') + (v('company') ? ', ' + v('company') : '') + '\n' + v('email');
    location.href = 'mailto:' + f.dataset.to + '?subject=' + encodeURIComponent(f.dataset.subject + ': ' + v('name')) + '&body=' + encodeURIComponent(body);
  });
})();
