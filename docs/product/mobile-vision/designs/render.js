/* Fills every [data-en]/[data-am] node with the active language and applies the
   theme. Use ?lang=am&theme=dark, or call window.__zenovaRender(lang, theme). */
(function () {
  function render(lang, theme) {
    document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    document
      .querySelectorAll("[data-en]")
      .forEach(function (node) {
        var value = node.getAttribute("data-" + lang);
        if (value !== null) node.textContent = value;
      });
  }
  window.__zenovaRender = render;
  var params = new URLSearchParams(location.search);
  render(params.get("lang") || "en", params.get("theme") || "light");
})();
