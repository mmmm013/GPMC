/* A way back, always (GD, 2026-12-15: "When you go into the help page, there's no way to get back.").
   The Back buttons go back to the page the visitor came from on this site, or home (trudaze.com) when they arrived
   from somewhere else. The same rule as the other sites' help pages. Sends nothing anywhere. */
(function () {
  'use strict';
  var links = document.querySelectorAll('[data-back]');
  for (var i = 0; i < links.length; i++) {
    links[i].addEventListener('click', function (e) {
      try {
        var ref = document.referrer ? new URL(document.referrer) : null;
        if (ref && ref.origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); }
      } catch (x) { /* a plain link home */ }
    });
  }
})();
