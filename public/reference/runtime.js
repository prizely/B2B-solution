/* Local interaction adapter for the captured design. No tracking or remote form handlers. */
(function () {
  window.initializeReference = function (root) {
    const $ = window.jQuery;
    const $root = $(root);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cleanups = [];
    const listen = (el, event, callback) => { el.addEventListener(event, callback); cleanups.push(() => el.removeEventListener(event, callback)); };
    const $sliders = [];
    const initializeSlider = (element, options) => {
      const slider = $(element);
      if (!slider.length || slider.hasClass('slick-initialized')) return;
      slider.slick({ ...options, speed: reduced.matches ? 0 : 500, autoplay: Boolean(options.autoplay && !reduced.matches), accessibility: true, pauseOnFocus: true, pauseOnHover: true });
      $sliders.push(slider);
      slider.removeClass('hidden');
    };
    $root.find('.bannerList').each(function () {
      if ($(this).children('.item').length < 2) { $(this).removeClass('hidden'); return; }
      const dots = $('<div class="dotsBox"></div>').appendTo($(this).parent());
      initializeSlider(this, { infinite: true, slidesToShow: 1, slidesToScroll: 1, fade: true, arrows: false, autoplay: true, autoplaySpeed: 5000, cssEase: 'ease-in-out', dots: true, dotsClass: 'dots', appendDots: dots });
      const slider = $(this);
      listen(dots[0], 'focusin', () => slider.slick('slickPause'));
      const pause = document.createElement('button');
      pause.className = 'reference-pause';
      pause.textContent = document.documentElement.lang === 'en' ? 'Pause carousel' : '暫停輪播';
      pause.setAttribute('aria-pressed', 'false');
      listen(pause, 'click', () => { const paused = pause.getAttribute('aria-pressed') !== 'true'; slider.slick(paused ? 'slickPause' : 'slickPlay'); pause.setAttribute('aria-pressed', String(paused)); });
      dots[0].appendChild(pause);
    });
    const partner = root.querySelector('.partnerList');
    let partnerMode = '';
    const partnerResize = () => {
      if (!partner) return;
      const mode = window.innerWidth <= 640 ? 'small' : window.innerWidth < 768 ? 'medium' : 'desktop';
      if (mode === partnerMode) return;
      partnerMode = mode;
      if ($(partner).hasClass('slick-initialized')) $(partner).slick('unslick');
      $(partner).parent().find('.dotsBox').remove();
      if (mode === 'desktop') return;
      const dots = $('<div class="dotsBox"></div>').appendTo($(partner).parent());
      initializeSlider(partner, { infinite: true, slidesToShow: mode === 'small' ? 1 : 3, slidesToScroll: mode === 'small' ? 1 : 3, rows: mode === 'small' ? 2 : 1, slidesPerRow: mode === 'small' ? 2 : 1, arrows: false, autoplay: false, dots: true, dotsClass: 'dots', appendDots: dots });
    };
    partnerResize(); listen(window, 'resize', partnerResize);

    const wrap = root.querySelector('.wrapBox');
    const menu = document.createElement('div'); menu.className = 'mobileMenuBox'; menu.id = 'reference-mobile-menu';
    const menuWrap = document.createElement('div'); menuWrap.className = 'wrap'; menu.appendChild(menuWrap);
    const desktopMenu = root.querySelector('header .menu ul');
    if (desktopMenu) { const clone = desktopMenu.cloneNode(true); clone.classList.add('mMenu'); menuWrap.appendChild(clone); }
    const social = root.querySelector('header .social');
    if (social) { const clone = social.cloneNode(true); clone.className = 'mSocial'; menuWrap.appendChild(clone); }
    const mask = document.createElement('div'); mask.className = 'menuMask';
    wrap.append(menu, mask);
    const toggle = root.querySelector('.mobileMenuButton');
    if (toggle) { toggle.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Open menu' : '開啟選單'); toggle.setAttribute('aria-controls', menu.id); toggle.setAttribute('aria-expanded', 'false'); }
    const closeMenu = () => { menu.classList.remove('open'); toggle?.classList.remove('open'); $(mask).stop(true, true).fadeOut(reduced.matches ? 0 : 200); toggle?.setAttribute('aria-expanded', 'false'); };
    if (toggle) listen(toggle, 'click', () => { if (menu.classList.contains('open')) closeMenu(); else { menu.classList.add('open'); toggle.classList.add('open'); $(mask).fadeIn(reduced.matches ? 0 : 200); toggle.setAttribute('aria-expanded', 'true'); } });
    listen(mask, 'click', closeMenu);
    for (const item of menu.querySelectorAll('.mMenu > li')) {
      const link = item.querySelector('.link'), sub = item.querySelector('.subMenu');
      if (!link || !sub) continue;
      link.classList.add('mDropDown'); link.setAttribute('aria-expanded', 'false');
      listen(link, 'click', event => { event.preventDefault(); const expanded = link.getAttribute('aria-expanded') !== 'true'; link.setAttribute('aria-expanded', String(expanded)); $(sub).stop(true, true).slideToggle(reduced.matches ? 0 : 200); });
    }
    for (const item of root.querySelectorAll('header .menu li')) {
      const link = item.querySelector('.link'), sub = item.querySelector('.subMenu');
      if (!link || !sub) continue;
      link.setAttribute('aria-haspopup', 'true');
      listen(link, 'click', event => { if (link.getAttribute('href') === '#') { event.preventDefault(); item.classList.toggle('keyboard-open'); } });
      listen(item, 'focusout', event => { if (!item.contains(event.relatedTarget)) item.classList.remove('keyboard-open'); });
    }
    const tabs = root.querySelectorAll('.tabList');
    tabs.forEach(list => {
      const links = [...list.querySelectorAll('a')];
      const select = (link) => {
        const target = link.getAttribute('href');
        if (!target?.startsWith('#')) return;
        const panel = root.querySelector(target);
        if (!panel) return;
        links.forEach(item => item.classList.toggle('current', item.getAttribute('href') === target));
        const panels = list.parentElement.querySelectorAll('.tabContentBox');
        panels.forEach(item => { item.style.display = item === panel ? 'block' : 'none'; });
        $(panel).find('.slick-initialized').each(function () { $(this).slick('setPosition'); });
      };
      links.forEach(link => listen(link, 'click', event => { event.preventDefault(); select(link); }));
      if (links[0]) select(links[0]);
      const mobile = document.createElement('div'); mobile.className = 'mTabList';
      const button = document.createElement('button'); button.className = 'mainText'; button.textContent = links[0]?.textContent;
      const options = document.createElement('div'); options.className = 'mTabBox';
      mobile.append(button, options); list.after(mobile);
      listen(button, 'click', () => $(options).fadeToggle(reduced.matches ? 0 : 150));
      links.forEach(link => { const option = link.cloneNode(true); options.appendChild(option); listen(option, 'click', event => { event.preventDefault(); select(link); button.textContent = link.textContent; $(options).hide(); }); });
    });
    $root.find('.carouselBoxList').each(function () { initializeSlider(this, { infinite: true, slidesToShow: 4, slidesToScroll: 4, arrows: true, prevArrow: '<button class="slideArrow prev" aria-label="Previous"></button>', nextArrow: '<button class="slideArrow next" aria-label="Next"></button>', dots: false, autoplay: true, autoplaySpeed: 3000, cssEase: 'ease-in-out', responsive: [{ breakpoint: 768, settings: { slidesToShow: 3, slidesToScroll: 3 } }, { breakpoint: 481, settings: { slidesToShow: 2, slidesToScroll: 2 } }] }); });
    $root.find('.albumLarge').each(function () { initializeSlider(this, { slidesToShow: 1, arrows: false, fade: true, asNavFor: '.albumSmall', cssEase: 'ease-in-out' }); });
    $root.find('.albumSmall').each(function () { initializeSlider(this, { slidesToShow: 4, slidesToScroll: 1, arrows: false, focusOnSelect: true, asNavFor: '.albumLarge', cssEase: 'ease-in-out', responsive: [{ breakpoint: 541, settings: { slidesToShow: 3 } }] }); });

    const dates = [...root.querySelectorAll('.cd-h-timeline__date')], events = [...root.querySelectorAll('.cd-h-timeline__event')];
    if (dates.length) {
      const timeline = root.querySelector('.cd-h-timeline'); timeline.classList.add('cd-h-timeline--loaded');
      const line = root.querySelector('.cd-h-timeline__line'); line.style.width = `${dates.length * 140 + 120}px`;
      dates.forEach((date, i) => { date.style.left = `${80 + i * 140}px`; });
      let selected = 0;
      const selectDate = (index, scrollToDate = true) => { selected = Math.max(0, Math.min(dates.length - 1, index)); dates.forEach((date, i) => date.classList.toggle('cd-h-timeline__date--selected', i === selected)); events.forEach((event, i) => { event.classList.toggle('cd-h-timeline__event--selected', i === selected); }); const event = events[selected]; if (event) { const list = event.closest('.cd-h-timeline__events'); if (list) list.style.height = `${event.offsetHeight}px`; } const fill = root.querySelector('.cd-h-timeline__filling-line'); if (fill) fill.style.transform = `scaleX(${(80 + selected * 140) / (dates.length * 140 + 120)})`; if (scrollToDate) dates[selected].scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'nearest', inline: 'center' }); };
      dates.forEach((date, i) => listen(date, 'click', event => { event.preventDefault(); selectDate(i); }));
      root.querySelectorAll('.cd-h-timeline__navigation').forEach(button => listen(button, 'click', event => { event.preventDefault(); selectDate(selected + (button.classList.contains('cd-h-timeline__navigation--prev') ? -1 : 1)); }));
      selectDate(Math.max(0, dates.findIndex(date => date.classList.contains('cd-h-timeline__date--selected'))), false);
      listen(window, 'resize', () => selectDate(selected, false));
      root.querySelectorAll('.cd-h-timeline__event img').forEach(img => listen(img, 'load', () => selectDate(selected, false)));
    }
    root.querySelectorAll('.openForm').forEach(link => listen(link, 'click', event => { event.preventDefault(); root.querySelector('.formBookingBox')?.classList.add('open'); }));
    root.querySelectorAll('.formBookingBox .buttonClose').forEach(button => listen(button, 'click', () => root.querySelector('.formBookingBox')?.classList.remove('open')));
    root.querySelectorAll('.accordion-header').forEach(header => {
      header.setAttribute('role', 'button'); header.setAttribute('tabindex', '0'); header.setAttribute('aria-expanded', 'false');
      const toggleAccordion = () => { const body = header.nextElementSibling; if (!body) return; const expanded = !body.classList.contains('open'); body.classList.toggle('open', expanded); header.classList.toggle('active', expanded); header.setAttribute('aria-expanded', String(expanded)); };
      listen(header, 'click', toggleAccordion);
      listen(header, 'keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleAccordion(); } });
    });
    const firstAccordion = root.querySelector('.accordion-header'); if (firstAccordion) firstAccordion.click();
    const schoolYears = root.querySelector('#albyear');
    if (schoolYears) {
      const listedYears = new Set([...schoolYears.options].map(option => option.textContent.trim()));
      const eventYears = new Set([...root.querySelectorAll('.cardList [data-event-year]')].map(card => card.dataset.eventYear));
      for (const year of [...eventYears].sort().reverse()) {
        if (year && !listedYears.has(year)) schoolYears.add(new Option(year, year));
      }
    }
    root.querySelectorAll('[data-local-form]').forEach(form => listen(form, 'submit', event => {
      event.preventDefault();
      const cards = [...root.querySelectorAll('.albumList .cardList > li')];
      const query = String(new FormData(form).get('name') || '').trim().toLowerCase();
      const selectors = [...form.querySelectorAll('select')].filter(select => select.value);
      cards.forEach(card => {
        const text = card.textContent.toLowerCase(), href = card.querySelector('a')?.getAttribute('href') || '';
        card.hidden = Boolean(query && !text.includes(query)) || selectors.some(select => {
          const label = select.selectedOptions[0].textContent.trim();
          if (select.id === 'albproduct') return !card.querySelector(`.signature_${select.value}`);
          if (select.id === 'albyear') return card.hasAttribute('data-event-year') ? card.dataset.eventYear !== label : !href.includes(label);
          return !text.includes(label.toLowerCase());
        });
      });
    }));
    root.querySelector('#reset_filter')?.addEventListener('click', event => { event.preventDefault(); root.querySelector('.filterSection form')?.reset(); root.querySelectorAll('.albumList .cardList > li').forEach(card => { card.hidden = false; }); });
    listen(root, 'keydown', event => { if (event.key !== 'Escape') return; if (menu.classList.contains('open')) { closeMenu(); toggle?.focus(); } root.querySelector('.formBookingBox')?.classList.remove('open'); root.querySelectorAll('.keyboard-open').forEach(item => item.classList.remove('keyboard-open')); });
    const top = root.querySelector('#back-to-top'), widget = root.querySelector('.footer-widget');
    const scroll = () => { if (top) top.style.display = window.scrollY > 50 ? 'block' : 'none'; if (widget) widget.style.display = window.scrollY > 50 ? 'block' : 'none'; };
    listen(window, 'scroll', scroll); if (window.scrollY > 50) scroll(); else if (top) top.style.display = 'none';
    if (top) { top.setAttribute('role', 'button'); top.setAttribute('tabindex', '0'); top.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Back to top' : '返回頂部'); const go = () => window.scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' }); listen(top, 'click', go); listen(top, 'keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); } }); }
    const motion = () => $sliders.forEach(slider => { if (slider.hasClass('slick-initialized') && reduced.matches) slider.slick('slickPause'); });
    listen(reduced, 'change', motion);
    return () => { cleanups.forEach(cleanup => cleanup()); $sliders.forEach(slider => { try { if (slider.hasClass('slick-initialized')) slider.slick('unslick'); } catch { /* DOM may already have been replaced by a saved CMS draft. */ } }); menu.remove(); mask.remove(); };
  };
})();
