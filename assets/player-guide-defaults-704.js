if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  for (const topic of document.querySelectorAll('#playerGuideView .guide-topic-card details:not([data-guide-start-collapsed])')) {
    topic.open = true;
  }
}
