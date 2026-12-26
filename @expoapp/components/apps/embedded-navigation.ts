const NEUPGROUP_DOMAIN = 'neupgroup.com';

// Adds the embedded mode flag to NeupGroup pages and returns null for other hosts.
export function addEmbeddedMode(url: string) {
  try {
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname.toLowerCase();
    const isNeupGroupPage = hostname === NEUPGROUP_DOMAIN || hostname.endsWith(`.${NEUPGROUP_DOMAIN}`);
    if (!isNeupGroupPage) return null;

    parsedUrl.searchParams.set('embedded', 'true');
    return parsedUrl.toString();
  } catch {
    return null;
  }
}

// Rewrites NeupGroup links in the DOM and immediately before link activation.
export const EMBEDDED_LINK_SCRIPT = `
  (function () {
    if (window.__neupEmbeddedLinksInstalled) return;
    window.__neupEmbeddedLinksInstalled = true;

    function addEmbeddedModeToLink(link) {
      if (!link || !link.getAttribute('href')) return;
      try {
        var url = new URL(link.getAttribute('href'), window.location.href);
        var hostname = url.hostname.toLowerCase();
        if (hostname !== '${NEUPGROUP_DOMAIN}' && !hostname.endsWith('.${NEUPGROUP_DOMAIN}')) return;
        if (url.searchParams.get('embedded') === 'true') return;
        url.searchParams.set('embedded', 'true');
        link.setAttribute('href', url.toString());
      } catch (error) {}
    }

    function updateLinks() {
      if (!document.querySelectorAll) return;
      document.querySelectorAll('a[href]').forEach(addEmbeddedModeToLink);
    }

    function handleLinkActivation(event) {
      var target = event.target;
      if (target && target.nodeType === 3) target = target.parentElement;
      var link = target && target.closest ? target.closest('a[href]') : null;
      addEmbeddedModeToLink(link);
    }

    document.addEventListener('click', handleLinkActivation, true);
    document.addEventListener('auxclick', handleLinkActivation, true);

    function observePage() {
      updateLinks();
      if (!document.documentElement || typeof MutationObserver === 'undefined') return;
      new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
          if (mutation.type === 'attributes') {
            addEmbeddedModeToLink(mutation.target);
            return;
          }
          if (mutation.addedNodes) {
            mutation.addedNodes.forEach(function (node) {
              if (node.nodeType !== 1) return;
              if (node.matches && node.matches('a[href]')) addEmbeddedModeToLink(node);
              if (node.querySelectorAll) node.querySelectorAll('a[href]').forEach(addEmbeddedModeToLink);
            });
          }
        });
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['href'],
        childList: true,
        subtree: true,
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observePage, { once: true });
    } else {
      observePage();
    }

    var lastScrollY = -1;
    var scrollFrame = 0;
    function reportScroll(event) {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(function () {
        scrollFrame = 0;
        var target = event && event.target;
        var scrollY = target && target.scrollTop !== undefined
          ? target.scrollTop
          : (window.scrollY || document.documentElement.scrollTop || 0);
        if (scrollY === lastScrollY) return;
        lastScrollY = scrollY;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'neup-scroll', y: scrollY }));
        }
      });
    }
    window.addEventListener('scroll', reportScroll, { passive: true });
    document.addEventListener('scroll', reportScroll, true);
  })();
  true;
`;
