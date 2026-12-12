"""Trusted DOM measurements shared by document rendering and visual QA."""

DOCUMENT_INTEGRITY_SCRIPT = """(sheet) => {
  const bounds = sheet.getBoundingClientRect();
  const inner = sheet.querySelector(".sheet-inner");
  const problems = [];
  const footerLine = sheet.querySelector(".footer-line");
  if (inner.scrollHeight > inner.clientHeight || inner.scrollWidth > inner.clientWidth)
    problems.push("page content overflow");
  for (const el of sheet.querySelectorAll(
    "h1,h2,h3,h4,p,li,dt,dd,figcaption,.photo-frame,.investment-value,.milestone,.service-card,.offer-panel,.warranty-panel",
  )) {
    const rect = el.getBoundingClientRect();
    if (
      rect.left < bounds.left - 1 ||
      rect.right > bounds.right + 1 ||
      rect.bottom > bounds.bottom + 1
    )
      problems.push("outside page: " + el.textContent.slice(0, 80));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      problems.push("text width overflow: " + el.textContent.slice(0, 80));
    if (
      footerLine &&
      !el.closest(".doc-footer") &&
      rect.bottom > footerLine.getBoundingClientRect().top - 4
    )
      problems.push("content reaches footer: " + el.textContent.slice(0, 80));
  }
  for (const img of sheet.querySelectorAll("img"))
    if (!img.complete || img.naturalWidth === 0) problems.push("unloaded image");
  return {
    group: sheet.dataset.group,
    pageId: sheet.dataset.pageId,
    layout: sheet.dataset.layout,
    contentHeight: inner.scrollHeight,
    boxHeight: inner.clientHeight,
    problems,
  };
}"""
